use anchor_lang::{
    prelude::Pubkey,
    solana_program::{instruction::Instruction, system_program},
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use attendly_attendance::{
    accounts, instruction, AttendanceAnchor, ProgramConfig, INITIAL_AUTHORITY,
};
use litesvm::LiteSVM;
use solana_keypair::{read_keypair_file, Keypair};
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;

fn send_instruction(
    svm: &mut LiteSVM,
    fee_payer: &Keypair,
    instruction: Instruction,
) -> Result<(), String> {
    let message = Message::new_with_blockhash(
        &[instruction],
        Some(&fee_payer.pubkey()),
        &svm.latest_blockhash(),
    );
    let transaction =
        VersionedTransaction::try_new(VersionedMessage::Legacy(message), &[fee_payer])
            .map_err(|error| error.to_string())?;
    svm.send_transaction(transaction)
        .map(|_| ())
        .map_err(|error| format!("{error:?}"))
}

#[test]
fn initializes_authorized_config_and_anchors_only_an_opaque_commitment() {
    let authority_path =
        std::env::var("ANCHOR_WALLET").expect("ANCHOR_WALLET must point to the local test keypair");
    let authority =
        read_keypair_file(authority_path).expect("could not read the local test keypair");
    assert_eq!(authority.pubkey(), INITIAL_AUTHORITY);

    let program_id = attendly_attendance::id();
    let config = Pubkey::find_program_address(&[b"config"], &program_id).0;
    let commitment = [0x42; 32];
    let attendance_anchor =
        Pubkey::find_program_address(&[b"attendance", commitment.as_ref()], &program_id).0;

    let mut svm = LiteSVM::new();
    let program_bytes = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/attendly_attendance.so"
    ));
    svm.add_program(program_id, program_bytes)
        .expect("failed to load the Anchor program");
    svm.airdrop(&authority.pubkey(), 2_000_000_000)
        .expect("failed to fund local test authority");

    let initialize = Instruction::new_with_bytes(
        program_id,
        &instruction::Initialize {}.data(),
        accounts::Initialize {
            config,
            authority: authority.pubkey(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send_instruction(&mut svm, &authority, initialize).expect("authorized initialization failed");

    let config_account = svm
        .get_account(&config)
        .expect("config PDA was not created");
    assert_eq!(config_account.owner, program_id);
    let mut config_bytes = config_account.data.as_slice();
    let config_state =
        ProgramConfig::try_deserialize(&mut config_bytes).expect("invalid config data");
    assert_eq!(config_state.authority, authority.pubkey());

    let anchor = Instruction::new_with_bytes(
        program_id,
        &instruction::AnchorAttendance { commitment }.data(),
        accounts::AnchorAttendance {
            config,
            attendance_anchor,
            authority: authority.pubkey(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send_instruction(&mut svm, &authority, anchor.clone()).expect("authorized proof anchor failed");

    let proof_account = svm
        .get_account(&attendance_anchor)
        .expect("proof PDA was not created");
    assert_eq!(proof_account.owner, program_id);
    assert_eq!(proof_account.data.len(), 40);
    let mut proof_bytes = proof_account.data.as_slice();
    let proof = AttendanceAnchor::try_deserialize(&mut proof_bytes).expect("invalid proof data");
    assert_eq!(proof.commitment, commitment);

    assert!(
        send_instruction(&mut svm, &authority, anchor).is_err(),
        "duplicate proof must be rejected"
    );

    let attacker = Keypair::new();
    svm.airdrop(&attacker.pubkey(), 1_000_000_000)
        .expect("failed to fund local test attacker");
    let unauthorized_commitment = [0x99; 32];
    let unauthorized_pda = Pubkey::find_program_address(
        &[b"attendance", unauthorized_commitment.as_ref()],
        &program_id,
    )
    .0;
    let unauthorized_instruction = Instruction::new_with_bytes(
        program_id,
        &instruction::AnchorAttendance {
            commitment: unauthorized_commitment,
        }
        .data(),
        accounts::AnchorAttendance {
            config,
            attendance_anchor: unauthorized_pda,
            authority: attacker.pubkey(),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    assert!(
        send_instruction(&mut svm, &attacker, unauthorized_instruction).is_err(),
        "a non-authority signer must not anchor proofs",
    );
    assert!(svm.get_account(&unauthorized_pda).is_none());
}
