use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::error::StakingError;
use crate::events::Unstaked;
use crate::state::{Pool, StakeAccount};

/// Withdraw staked tokens. Allowed while paused: pausing must not trap funds.
pub fn unstake(ctx: Context<Unstake>, amount: u64) -> Result<()> {
    require!(amount > 0, StakingError::ZeroAmount);
    let pool = &mut ctx.accounts.pool;

    let now = Clock::get()?.unix_timestamp;
    pool.accrue(now)?;

    let stake = &mut ctx.accounts.stake_account;
    stake.settle(pool.reward_per_token_stored)?;
    require!(stake.amount >= amount, StakingError::InsufficientStake);

    let staking_mint = pool.staking_mint;
    let reward_mint = pool.reward_mint;
    let bump = [pool.bump];
    let signer_seeds: &[&[&[u8]]] = &[&[b"pool", staking_mint.as_ref(), reward_mint.as_ref(), &bump]];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.staking_vault.to_account_info(),
                to: ctx.accounts.staker_tokens.to_account_info(),
                authority: pool.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    stake.amount = stake.amount.checked_sub(amount).ok_or(StakingError::MathOverflow)?;
    pool.total_staked = pool.total_staked.checked_sub(amount).ok_or(StakingError::MathOverflow)?;

    emit!(Unstaked {
        pool: pool.key(),
        owner: stake.owner,
        amount,
        total_staked: pool.total_staked,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Unstake<'info> {
    #[account(
        mut,
        seeds = [b"pool", pool.staking_mint.as_ref(), pool.reward_mint.as_ref()],
        bump = pool.bump
    )]
    pub pool: Account<'info, Pool>,

    #[account(
        mut,
        seeds = [b"stake", pool.key().as_ref(), staker.key().as_ref()],
        bump = stake_account.bump
    )]
    pub stake_account: Account<'info, StakeAccount>,

    #[account(mut, address = pool.staking_vault)]
    pub staking_vault: Account<'info, TokenAccount>,

    #[account(mut)]
    pub staker: Signer<'info>,

    #[account(mut, token::mint = pool.staking_mint, token::authority = staker)]
    pub staker_tokens: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}
