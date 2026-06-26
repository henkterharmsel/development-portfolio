use anchor_lang::prelude::*;

use crate::error::StakingError;

/// Fixed-point scaling for the reward-per-token accumulator. Rewards are tracked
/// per staked token at this precision and divided back out on payout, so small
/// stakes over short intervals still accrue instead of rounding straight to zero.
pub const ACC_PRECISION: u128 = 1_000_000_000_000; // 1e12

#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub authority: Pubkey,
    pub staking_mint: Pubkey,
    pub reward_mint: Pubkey,
    pub staking_vault: Pubkey,
    pub reward_vault: Pubkey,
    /// Reward tokens emitted per second, shared across all stakers by weight.
    pub reward_rate: u64,
    /// Accumulated reward per staked token, scaled by `ACC_PRECISION`.
    pub reward_per_token_stored: u128,
    /// Unix time the accumulator was last brought current.
    pub last_update_time: i64,
    pub total_staked: u64,
    pub paused: bool,
    pub bump: u8,
}

impl Pool {
    /// The accumulator brought current to `now`, without writing it back. While
    /// nothing is staked the accumulator holds: emissions over an empty pool are
    /// not credited to anyone.
    pub fn reward_per_token(&self, now: i64) -> Result<u128> {
        if self.total_staked == 0 {
            return Ok(self.reward_per_token_stored);
        }
        let dt = now.saturating_sub(self.last_update_time);
        if dt <= 0 {
            return Ok(self.reward_per_token_stored);
        }
        let added = (dt as u128)
            .checked_mul(self.reward_rate as u128)
            .and_then(|v| v.checked_mul(ACC_PRECISION))
            .and_then(|v| v.checked_div(self.total_staked as u128))
            .ok_or(StakingError::MathOverflow)?;
        self.reward_per_token_stored
            .checked_add(added)
            .ok_or(StakingError::MathOverflow.into())
    }

    /// Bring the accumulator current. Call before any action that changes a stake
    /// balance, the reward rate, or the total staked, so accrual up to this point
    /// is settled at the rate and weights that applied over the elapsed interval.
    pub fn accrue(&mut self, now: i64) -> Result<()> {
        self.reward_per_token_stored = self.reward_per_token(now)?;
        self.last_update_time = now;
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct StakeAccount {
    pub pool: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
    /// Accumulator value already credited to this staker.
    pub reward_per_token_paid: u128,
    /// Rewards earned but not yet claimed.
    pub rewards: u64,
    pub bump: u8,
}

impl StakeAccount {
    /// Rewards owed at accumulator value `rpt`, including already-banked rewards.
    pub fn earned(&self, rpt: u128) -> Result<u64> {
        let delta = rpt.checked_sub(self.reward_per_token_paid).ok_or(StakingError::MathOverflow)?;
        let pending = (self.amount as u128)
            .checked_mul(delta)
            .and_then(|v| v.checked_div(ACC_PRECISION))
            .ok_or(StakingError::MathOverflow)?;
        let total = (self.rewards as u128).checked_add(pending).ok_or(StakingError::MathOverflow)?;
        u64::try_from(total).map_err(|_| StakingError::MathOverflow.into())
    }

    /// Bank earned rewards and mark this staker current with the accumulator.
    pub fn settle(&mut self, rpt: u128) -> Result<()> {
        self.rewards = self.earned(rpt)?;
        self.reward_per_token_paid = rpt;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pool(reward_rate: u64, total_staked: u64) -> Pool {
        Pool {
            authority: Pubkey::default(),
            staking_mint: Pubkey::default(),
            reward_mint: Pubkey::default(),
            staking_vault: Pubkey::default(),
            reward_vault: Pubkey::default(),
            reward_rate,
            reward_per_token_stored: 0,
            last_update_time: 1_000,
            total_staked,
            paused: false,
            bump: 0,
        }
    }

    fn stake(amount: u64) -> StakeAccount {
        StakeAccount {
            pool: Pubkey::default(),
            owner: Pubkey::default(),
            amount,
            reward_per_token_paid: 0,
            rewards: 0,
            bump: 0,
        }
    }

    #[test]
    fn empty_pool_does_not_accrue() {
        // Emissions over an empty pool are dropped, not banked for later stakers.
        let p = pool(10, 0);
        assert_eq!(p.reward_per_token(p.last_update_time + 100).unwrap(), 0);
    }

    #[test]
    fn time_does_not_run_backwards() {
        let p = pool(10, 100);
        assert_eq!(p.reward_per_token(p.last_update_time - 50).unwrap(), 0);
    }

    #[test]
    fn sole_staker_earns_rate_times_elapsed() {
        // A single staker holding the entire pool earns exactly reward_rate per
        // second, independent of the stake size or the accumulator scaling.
        let mut p = pool(10, 100);
        p.accrue(p.last_update_time + 50).unwrap();
        let s = StakeAccount { amount: 100, ..stake(100) };
        assert_eq!(s.earned(p.reward_per_token_stored).unwrap(), 10 * 50);
    }

    #[test]
    fn rewards_split_by_weight() {
        // Two stakers over the same interval split emissions in proportion to
        // their stake, and the parts sum to the total emitted (no dust lost here).
        let mut p = pool(100, 100);
        let dt = 60;
        p.accrue(p.last_update_time + dt).unwrap();
        let rpt = p.reward_per_token_stored;

        let small = stake(30).earned(rpt).unwrap();
        let large = stake(70).earned(rpt).unwrap();
        assert_eq!(small, 30 * 100 * dt as u64 / 100);
        assert_eq!(large, 70 * 100 * dt as u64 / 100);
        assert_eq!(small + large, 100 * dt as u64);
    }

    #[test]
    fn settle_banks_rewards_and_advances_paid() {
        let mut p = pool(10, 100);
        p.accrue(p.last_update_time + 50).unwrap();
        let mut s = stake(100);
        s.settle(p.reward_per_token_stored).unwrap();
        assert_eq!(s.rewards, 500);
        assert_eq!(s.reward_per_token_paid, p.reward_per_token_stored);
        // Settling again at the same accumulator earns nothing new.
        s.settle(p.reward_per_token_stored).unwrap();
        assert_eq!(s.rewards, 500);
    }

    #[test]
    fn earned_includes_already_banked_rewards() {
        let mut s = stake(100);
        s.rewards = 250;
        // No further accrual (paid == rpt), so only the banked amount is owed.
        assert_eq!(s.earned(s.reward_per_token_paid).unwrap(), 250);
    }
}
