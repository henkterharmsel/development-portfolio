use anchor_lang::prelude::*;

use crate::error::StakingError;
use crate::events::{PausedSet, RewardRateSet};
use crate::state::Pool;

/// Change the emission rate. Accrual is settled at the old rate first, so the new
/// rate only applies going forward.
pub fn set_reward_rate(ctx: Context<AdminOnly>, reward_rate: u64) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    let now = Clock::get()?.unix_timestamp;
    pool.accrue(now)?;
    pool.reward_rate = reward_rate;
    emit!(RewardRateSet {
        pool: pool.key(),
        reward_rate,
    });
    Ok(())
}

/// Pause new stakes. Unstake and claim stay open while paused.
pub fn set_paused(ctx: Context<AdminOnly>, paused: bool) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    pool.paused = paused;
    emit!(PausedSet { pool: pool.key(), paused });
    Ok(())
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    #[account(
        mut,
        seeds = [b"pool", pool.staking_mint.as_ref(), pool.reward_mint.as_ref()],
        bump = pool.bump,
        has_one = authority @ StakingError::Unauthorized
    )]
    pub pool: Account<'info, Pool>,

    pub authority: Signer<'info>,
}
