use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::state::Pool;

/// Top up the reward vault. Permissionless: anyone may add rewards, and funding
/// is independent of the accumulator, so it neither credits nor dilutes accrual.
pub fn fund_rewards(ctx: Context<FundRewards>, amount: u64) -> Result<()> {
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.funder_tokens.to_account_info(),
                to: ctx.accounts.reward_vault.to_account_info(),
                authority: ctx.accounts.funder.to_account_info(),
            },
        ),
        amount,
    )
}

#[derive(Accounts)]
pub struct FundRewards<'info> {
    #[account(
        seeds = [b"pool", pool.staking_mint.as_ref(), pool.reward_mint.as_ref()],
        bump = pool.bump
    )]
    pub pool: Account<'info, Pool>,

    #[account(mut, address = pool.reward_vault)]
    pub reward_vault: Account<'info, TokenAccount>,

    #[account(mut)]
    pub funder: Signer<'info>,

    #[account(mut, token::mint = pool.reward_mint, token::authority = funder)]
    pub funder_tokens: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}
