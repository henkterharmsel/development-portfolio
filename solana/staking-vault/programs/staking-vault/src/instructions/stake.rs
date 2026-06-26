use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::error::StakingError;
use crate::events::Staked;
use crate::state::{Pool, StakeAccount};

pub fn stake(ctx: Context<Stake>, amount: u64) -> Result<()> {
    require!(amount > 0, StakingError::ZeroAmount);
    let pool = &mut ctx.accounts.pool;
    require!(!pool.paused, StakingError::Paused);

    let now = Clock::get()?.unix_timestamp;
    pool.accrue(now)?;

    let stake = &mut ctx.accounts.stake_account;
    stake.settle(pool.reward_per_token_stored)?;

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.staker_tokens.to_account_info(),
                to: ctx.accounts.staking_vault.to_account_info(),
                authority: ctx.accounts.staker.to_account_info(),
            },
        ),
        amount,
    )?;

    stake.pool = pool.key();
    stake.owner = ctx.accounts.staker.key();
    stake.bump = ctx.bumps.stake_account;
    stake.amount = stake.amount.checked_add(amount).ok_or(StakingError::MathOverflow)?;
    pool.total_staked = pool.total_staked.checked_add(amount).ok_or(StakingError::MathOverflow)?;

    emit!(Staked {
        pool: pool.key(),
        owner: stake.owner,
        amount,
        total_staked: pool.total_staked,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Stake<'info> {
    #[account(
        mut,
        seeds = [b"pool", pool.staking_mint.as_ref(), pool.reward_mint.as_ref()],
        bump = pool.bump
    )]
    pub pool: Account<'info, Pool>,

    #[account(
        init_if_needed,
        payer = staker,
        space = 8 + StakeAccount::INIT_SPACE,
        seeds = [b"stake", pool.key().as_ref(), staker.key().as_ref()],
        bump
    )]
    pub stake_account: Account<'info, StakeAccount>,

    #[account(mut, address = pool.staking_vault)]
    pub staking_vault: Account<'info, TokenAccount>,

    #[account(mut)]
    pub staker: Signer<'info>,

    #[account(mut, token::mint = pool.staking_mint, token::authority = staker)]
    pub staker_tokens: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
