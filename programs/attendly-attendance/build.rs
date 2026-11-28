use std::{env, fs, path::PathBuf};

fn main() {
    println!("cargo:rerun-if-env-changed=SOLANA_AUTHORITY_PUBLIC_KEY");
    let authority = env::var("SOLANA_AUTHORITY_PUBLIC_KEY")
        .expect("SOLANA_AUTHORITY_PUBLIC_KEY is required to build the Anchor program");
    let valid_base58 = authority.len() >= 32
        && authority.len() <= 44
        && authority
            .chars()
            .all(|character| "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".contains(character));
    if !valid_base58 {
        panic!("SOLANA_AUTHORITY_PUBLIC_KEY must be a base58 Solana public key");
    }

    let generated = format!("pub const INITIAL_AUTHORITY: Pubkey = pubkey!(\"{authority}\");\n");
    let output = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo OUT_DIR is missing"))
        .join("authority.rs");
    fs::write(output, generated).expect("could not write generated authority constant");
}
