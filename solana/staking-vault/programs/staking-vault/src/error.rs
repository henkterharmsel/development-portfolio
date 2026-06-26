use anchor_lang::prelude::*;

#[error_code]
pub enum StakingError {
    #[msg("Caller is not the pool authority")]
    Unauthorized,
    #[msg("Pool is paused")]
    Paused,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Staked balance is insufficient")]
    InsufficientStake,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("No rewards to claim")]
    NothingToClaim,
}
