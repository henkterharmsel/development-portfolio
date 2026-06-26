use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::error::StakingError;
use crate::events::Claimed;
use crate::state::{Pool, StakeAccount};

/// Pay out accrued rewards. The stake balance is left untouched.
pub fn claim(ctx: Context<Claim>) -> Result<()> {
    let pool = &mut ctx.accounts.pool;

    let now = Clock::get()?.unix_timestamp;
    pool.accrue(now)?;

    let stake = &mut ctx.accounts.stake_account;
    stake.settle(pool.reward_per_token_stored)?;

    let amount = stake.rewards;
    require!(amount > 0, StakingError::NothingToClaim);

    let staking_mint = pool.staking_mint;
    let reward_mint = pool.reward_mint;
    let bump = [pool.bump];
    let signer_seeds: &[&[&[u8]]] = &[&[b"pool", staking_mint.as_ref(), reward_mint.as_ref(), &bump]];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.reward_vault.to_account_info(),
                to: ctx.accounts.staker_rewards.to_account_info(),
                authority: pool.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    stake.rewards = 0;

    emit!(Claimed {
        pool: pool.key(),
        owner: stake.owner,
        amount,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct Claim<'info> {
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

    #[account(mut, address = pool.reward_vault)]
    pub reward_vault: Account<'info, TokenAccount>,

    #[account(mut)]
    pub staker: Signer<'info>,

    #[account(mut, token::mint = pool.reward_mint, token::authority = staker)]
    pub staker_rewards: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}
