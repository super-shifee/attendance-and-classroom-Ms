use anchor_lang::prelude::*;

include!(concat!(env!("OUT_DIR"), "/authority.rs"));

declare_id!("Aipf9SfbDw7aqZZz1hFjMzrywprsxt2rpXugrdg821Ah");

#[program]
pub mod attendly_attendance {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        ctx.accounts.config.authority = ctx.accounts.authority.key();
        Ok(())
    }

    pub fn anchor_attendance(
        ctx: Context<AnchorAttendance>,
        commitment: [u8; 32],
    ) -> Result<()> {
        ctx.accounts.attendance_anchor.commitment = commitment;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = authority, space = 8 + 32, seeds = [b"config"], bump)]
    pub config: Account<'info, ProgramConfig>,
    #[account(mut, address = INITIAL_AUTHORITY)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(commitment: [u8; 32])]
pub struct AnchorAttendance<'info> {
    #[account(seeds = [b"config"], bump, has_one = authority)]
    pub config: Account<'info, ProgramConfig>,
    #[account(
        init,
        payer = authority,
        space = 8 + 32,
        seeds = [b"attendance", commitment.as_ref()],
        bump
    )]
    pub attendance_anchor: Account<'info, AttendanceAnchor>,
    #[account(mut, address = INITIAL_AUTHORITY)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct ProgramConfig {
    pub authority: Pubkey,
}

#[account]
pub struct AttendanceAnchor {
    pub commitment: [u8; 32],
}
