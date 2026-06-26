use cosmwasm_std::{OverflowError, StdError, Uint128};
use cw_ownable::OwnershipError;
use cw_utils::PaymentError;
use thiserror::Error;

#[derive(Error, Debug, PartialEq)]
pub enum ContractError {
    #[error("{0}")]
    Std(#[from] StdError),

    #[error("{0}")]
    Payment(#[from] PaymentError),

    #[error("{0}")]
    Overflow(#[from] OverflowError),

    #[error("{0}")]
    Ownership(#[from] OwnershipError),

    #[error("Unauthorized")]
    Unauthorized,

    #[error("Price must be greater than zero")]
    ZeroPrice,

    #[error("Platform fee of {bps} bps exceeds the maximum of {max} bps")]
    FeeTooHigh { bps: u64, max: u64 },

    #[error("Token {token_id} of collection {collection} is not listed")]
    NotListed { collection: String, token_id: String },

    #[error("Token is already listed")]
    AlreadyListed,

    #[error("Sent {sent} but the price is {expected}")]
    WrongAmount { sent: Uint128, expected: Uint128 },

    #[error("Fees and royalties ({deducted}) exceed the sale price ({price})")]
    FeesExceedPrice { deducted: Uint128, price: Uint128 },
}
