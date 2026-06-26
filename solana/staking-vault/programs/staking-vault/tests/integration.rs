//! End-to-end tests against the compiled program in LiteSVM. The clock is set
//! explicitly so reward accrual is deterministic and can be asserted exactly.

// solana 2.3 moved the system program helpers to a separate crate and deprecated
// the solana_sdk re-exports. The re-exports still work; we keep using them rather
// than pull in another dependency just for a test harness.
#![allow(deprecated)]

use anchor_lang::{InstructionData, ToAccountMetas};
use litesvm::LiteSVM;
use solana_sdk::{
    clock::Clock,
    instruction::Instruction,
    program_pack::Pack,
    pubkey::Pubkey,
    signature::{Keypair, Signer},
    system_instruction, system_program, sysvar,
    transaction::Transaction,
};
use spl_token::state::{Account as TokenAccount, Mint};

const REWARD_RATE: u64 = 10; // reward tokens per second across the pool
const START_TS: i64 = 1_700_000_000;

fn program_so() -> Vec<u8> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/staking_vault.so");
    std::fs::read(path).expect("build the program first: `cargo-build-sbf`")
}

struct Env {
    svm: LiteSVM,
    authority: Keypair,
    staking_mint: Pubkey,
    reward_mint: Pubkey,
    pool: Pubkey,
    staking_vault: Pubkey,
    reward_vault: Pubkey,
}

fn set_time(svm: &mut LiteSVM, ts: i64) {
    let mut clock: Clock = svm.get_sysvar();
    clock.unix_timestamp = ts;
    svm.set_sysvar(&clock);
}

fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, signers: &[&Keypair]) -> Result<(), String> {
    let mut all = vec![payer];
    all.extend_from_slice(signers);
    let tx = Transaction::new_signed_with_payer(ixs, Some(&payer.pubkey()), &all, svm.latest_blockhash());
    svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.err))
}

fn token_balance(svm: &LiteSVM, account: &Pubkey) -> u64 {
    let raw = svm.get_account(account).expect("token account exists");
    TokenAccount::unpack(&raw.data).expect("valid token account").amount
}

fn create_mint(svm: &mut LiteSVM, payer: &Keypair) -> Pubkey {
    let mint = Keypair::new();
    let rent = svm.minimum_balance_for_rent_exemption(Mint::LEN);
    let create = system_instruction::create_account(&payer.pubkey(), &mint.pubkey(), rent, Mint::LEN as u64, &spl_token::ID);
    let init = spl_token::instruction::initialize_mint2(&spl_token::ID, &mint.pubkey(), &payer.pubkey(), None, 0).unwrap();
    send(svm, &[create, init], payer, &[&mint]).unwrap();
    mint.pubkey()
}

fn create_token_account(svm: &mut LiteSVM, payer: &Keypair, mint: &Pubkey, owner: &Pubkey) -> Pubkey {
    let account = Keypair::new();
    let rent = svm.minimum_balance_for_rent_exemption(TokenAccount::LEN);
    let create = system_instruction::create_account(&payer.pubkey(), &account.pubkey(), rent, TokenAccount::LEN as u64, &spl_token::ID);
    let init = spl_token::instruction::initialize_account3(&spl_token::ID, &account.pubkey(), mint, owner).unwrap();
    send(svm, &[create, init], payer, &[&account]).unwrap();
    account.pubkey()
}

fn mint_to(svm: &mut LiteSVM, payer: &Keypair, mint: &Pubkey, dest: &Pubkey, amount: u64) {
    let ix = spl_token::instruction::mint_to(&spl_token::ID, mint, dest, &payer.pubkey(), &[], amount).unwrap();
    send(svm, &[ix], payer, &[]).unwrap();
}

fn fund_actor(svm: &mut LiteSVM) -> Keypair {
    let kp = Keypair::new();
    svm.airdrop(&kp.pubkey(), 1_000_000_000).unwrap();
    kp
}

/// Stand up a pool with both mints, vault PDAs, and a funded reward vault.
fn setup() -> Env {
    let mut svm = LiteSVM::new();
    svm.add_program(staking_vault::ID, &program_so()).unwrap();
    set_time(&mut svm, START_TS);

    let authority = fund_actor(&mut svm);
    let staking_mint = create_mint(&mut svm, &authority);
    let reward_mint = create_mint(&mut svm, &authority);

    let (pool, _) = Pubkey::find_program_address(&[b"pool", staking_mint.as_ref(), reward_mint.as_ref()], &staking_vault::ID);
    let (staking_vault, _) = Pubkey::find_program_address(&[b"staking_vault", pool.as_ref()], &staking_vault::ID);
    let (reward_vault, _) = Pubkey::find_program_address(&[b"reward_vault", pool.as_ref()], &staking_vault::ID);

    let ix = Instruction {
        program_id: staking_vault::ID,
        accounts: staking_vault::accounts::InitializePool {
            authority: authority.pubkey(),
            staking_mint,
            reward_mint,
            pool,
            staking_vault,
            reward_vault,
            system_program: system_program::ID,
            token_program: spl_token::ID,
            rent: sysvar::rent::ID,
        }
        .to_account_metas(None),
        data: staking_vault::instruction::InitializePool { reward_rate: REWARD_RATE }.data(),
    };
    send(&mut svm, &[ix], &authority, &[]).unwrap();

    // Fund the reward vault so claims can be paid.
    let authority_rewards = create_token_account(&mut svm, &authority, &reward_mint, &authority.pubkey());
    mint_to(&mut svm, &authority, &reward_mint, &authority_rewards, 1_000_000);
    let fund = Instruction {
        program_id: staking_vault::ID,
        accounts: staking_vault::accounts::FundRewards {
            pool,
            reward_vault,
            funder: authority.pubkey(),
            funder_tokens: authority_rewards,
            token_program: spl_token::ID,
        }
        .to_account_metas(None),
        data: staking_vault::instruction::FundRewards { amount: 1_000_000 }.data(),
    };
    send(&mut svm, &[fund], &authority, &[]).unwrap();

    Env {
        svm,
        authority,
        staking_mint,
        reward_mint,
        pool,
        staking_vault,
        reward_vault,
    }
}

impl Env {
    /// Create a staker holding `balance` staking tokens.
    fn new_staker(&mut self, balance: u64) -> (Keypair, Pubkey) {
        let staker = fund_actor(&mut self.svm);
        let tokens = create_token_account(&mut self.svm, &self.authority, &self.staking_mint, &staker.pubkey());
        mint_to(&mut self.svm, &self.authority, &self.staking_mint, &tokens, balance);
        (staker, tokens)
    }

    fn stake_pda(&self, staker: &Pubkey) -> Pubkey {
        Pubkey::find_program_address(&[b"stake", self.pool.as_ref(), staker.as_ref()], &staking_vault::ID).0
    }

    fn stake(&mut self, staker: &Keypair, tokens: &Pubkey, amount: u64) -> Result<(), String> {
        let ix = Instruction {
            program_id: staking_vault::ID,
            accounts: staking_vault::accounts::Stake {
                pool: self.pool,
                stake_account: self.stake_pda(&staker.pubkey()),
                staking_vault: self.staking_vault,
                staker: staker.pubkey(),
                staker_tokens: *tokens,
                token_program: spl_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: staking_vault::instruction::Stake { amount }.data(),
        };
        send(&mut self.svm, &[ix], staker, &[])
    }

    fn unstake(&mut self, staker: &Keypair, tokens: &Pubkey, amount: u64) -> Result<(), String> {
        let ix = Instruction {
            program_id: staking_vault::ID,
            accounts: staking_vault::accounts::Unstake {
                pool: self.pool,
                stake_account: self.stake_pda(&staker.pubkey()),
                staking_vault: self.staking_vault,
                staker: staker.pubkey(),
                staker_tokens: *tokens,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
            data: staking_vault::instruction::Unstake { amount }.data(),
        };
        send(&mut self.svm, &[ix], staker, &[])
    }

    fn claim(&mut self, staker: &Keypair, rewards: &Pubkey) -> Result<(), String> {
        let ix = Instruction {
            program_id: staking_vault::ID,
            accounts: staking_vault::accounts::Claim {
                pool: self.pool,
                stake_account: self.stake_pda(&staker.pubkey()),
                reward_vault: self.reward_vault,
                staker: staker.pubkey(),
                staker_rewards: *rewards,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
            data: staking_vault::instruction::Claim {}.data(),
        };
        send(&mut self.svm, &[ix], staker, &[])
    }

    fn set_paused(&mut self, who: &Keypair, paused: bool) -> Result<(), String> {
        let ix = Instruction {
            program_id: staking_vault::ID,
            accounts: staking_vault::accounts::AdminOnly {
                pool: self.pool,
                authority: who.pubkey(),
            }
            .to_account_metas(None),
            data: staking_vault::instruction::SetPaused { paused }.data(),
        };
        send(&mut self.svm, &[ix], who, &[])
    }

    fn set_reward_rate(&mut self, who: &Keypair, reward_rate: u64) -> Result<(), String> {
        let ix = Instruction {
            program_id: staking_vault::ID,
            accounts: staking_vault::accounts::AdminOnly {
                pool: self.pool,
                authority: who.pubkey(),
            }
            .to_account_metas(None),
            data: staking_vault::instruction::SetRewardRate { reward_rate }.data(),
        };
        send(&mut self.svm, &[ix], who, &[])
    }

    fn warp(&mut self, seconds: i64) {
        let now: Clock = self.svm.get_sysvar();
        set_time(&mut self.svm, now.unix_timestamp + seconds);
    }
}

#[test]
fn stake_warp_claim_pays_rate_times_elapsed() {
    let mut env = setup();
    let (staker, tokens) = env.new_staker(5_000);
    let rewards = create_token_account(&mut env.svm, &env.authority, &env.reward_mint, &staker.pubkey());

    env.stake(&staker, &tokens, 1_000).unwrap();
    assert_eq!(token_balance(&env.svm, &env.staking_vault), 1_000, "vault takes custody");
    assert_eq!(token_balance(&env.svm, &tokens), 4_000);

    env.warp(100);
    env.claim(&staker, &rewards).unwrap();
    // Sole staker: exactly reward_rate * elapsed, regardless of stake size.
    assert_eq!(token_balance(&env.svm, &rewards), REWARD_RATE * 100);
}

#[test]
fn two_stakers_split_rewards_by_weight() {
    let mut env = setup();
    let (a, a_tokens) = env.new_staker(5_000);
    let (b, b_tokens) = env.new_staker(5_000);
    let a_rewards = create_token_account(&mut env.svm, &env.authority, &env.reward_mint, &a.pubkey());
    let b_rewards = create_token_account(&mut env.svm, &env.authority, &env.reward_mint, &b.pubkey());

    // Equal stake entered at the same time, so emissions split in half.
    env.stake(&a, &a_tokens, 1_000).unwrap();
    env.stake(&b, &b_tokens, 1_000).unwrap();
    env.warp(100);
    env.claim(&a, &a_rewards).unwrap();
    env.claim(&b, &b_rewards).unwrap();

    let total = REWARD_RATE * 100;
    assert_eq!(token_balance(&env.svm, &a_rewards), total / 2);
    assert_eq!(token_balance(&env.svm, &b_rewards), total / 2);
}

#[test]
fn unstake_returns_principal_and_leaves_rewards_claimable() {
    let mut env = setup();
    let (staker, tokens) = env.new_staker(5_000);
    let rewards = create_token_account(&mut env.svm, &env.authority, &env.reward_mint, &staker.pubkey());

    env.stake(&staker, &tokens, 1_000).unwrap();
    env.warp(50);
    env.unstake(&staker, &tokens, 1_000).unwrap();

    assert_eq!(token_balance(&env.svm, &tokens), 5_000, "principal returned in full");
    assert_eq!(token_balance(&env.svm, &env.staking_vault), 0);

    // Rewards accrued before unstaking are still owed and claimable.
    env.claim(&staker, &rewards).unwrap();
    assert_eq!(token_balance(&env.svm, &rewards), REWARD_RATE * 50);
}

#[test]
fn pause_blocks_staking_but_not_unstaking() {
    let mut env = setup();
    let (staker, tokens) = env.new_staker(5_000);

    env.stake(&staker, &tokens, 1_000).unwrap();
    env.set_paused(&env.authority.insecure_clone(), true).unwrap();

    assert!(env.stake(&staker, &tokens, 1_000).is_err(), "staking is blocked while paused");
    env.unstake(&staker, &tokens, 1_000).expect("unstaking still works while paused");
    assert_eq!(token_balance(&env.svm, &tokens), 5_000);
}

#[test]
fn only_authority_can_change_config() {
    let mut env = setup();
    let intruder = fund_actor(&mut env.svm);

    assert!(env.set_reward_rate(&intruder, 999).is_err(), "non-authority rejected");
    env.set_reward_rate(&env.authority.insecure_clone(), 999)
        .expect("authority accepted");
}

#[test]
fn claim_with_no_rewards_fails() {
    let mut env = setup();
    let (staker, tokens) = env.new_staker(5_000);
    let rewards = create_token_account(&mut env.svm, &env.authority, &env.reward_mint, &staker.pubkey());

    env.stake(&staker, &tokens, 1_000).unwrap();
    // No time has passed, so there is nothing to claim.
    assert!(env.claim(&staker, &rewards).is_err());
}
