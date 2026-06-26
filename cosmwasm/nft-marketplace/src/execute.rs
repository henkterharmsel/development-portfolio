use cosmwasm_schema::cw_serde;
use cosmwasm_std::{from_json, to_json_binary, BankMsg, Coin, DepsMut, Env, Event, MessageInfo, Response, Uint128, WasmMsg};
use cw721::receiver::Cw721ReceiveMsg;
use cw_utils::must_pay;

use crate::error::ContractError;
use crate::helpers::{compute_payout, query_royalty, validate_fee};
use crate::msg::ListNft;
use crate::state::{listing_key, listings, Listing, CONFIG};

// Minimal cw721 transfer message. The cw721 0.22 `Cw721ExecuteMsg` is generic
// over extension types; we only ever send a plain transfer, so a local message
// keeps the outbound call free of those type parameters and works with any cw721.
#[cw_serde]
enum Cw721Transfer {
    TransferNft { recipient: String, token_id: String },
}

fn transfer_nft(collection: &str, recipient: String, token_id: String) -> Result<WasmMsg, ContractError> {
    Ok(WasmMsg::Execute {
        contract_addr: collection.to_string(),
        msg: to_json_binary(&Cw721Transfer::TransferNft { recipient, token_id })?,
        funds: vec![],
    })
}

/// A seller lists a token by sending it here with a `ListNft` payload. The
/// marketplace holds the token until it sells or the seller cancels.
pub fn receive_nft(deps: DepsMut, info: MessageInfo, wrapper: Cw721ReceiveMsg) -> Result<Response, ContractError> {
    let collection = info.sender; // the cw721 contract that forwarded the token
    let seller = deps.api.addr_validate(&wrapper.sender)?;
    let list: ListNft = from_json(&wrapper.msg)?;

    if list.price.amount.is_zero() {
        return Err(ContractError::ZeroPrice);
    }

    let key = listing_key(&collection, &wrapper.token_id);
    if listings().may_load(deps.storage, key.clone())?.is_some() {
        return Err(ContractError::AlreadyListed);
    }

    let listing = Listing {
        collection: collection.clone(),
        token_id: wrapper.token_id.clone(),
        seller: seller.clone(),
        price: list.price.clone(),
    };
    listings().save(deps.storage, key, &listing)?;

    let event = Event::new("list")
        .add_attribute("collection", collection)
        .add_attribute("token_id", wrapper.token_id)
        .add_attribute("seller", seller)
        .add_attribute("price", list.price.to_string());
    Ok(Response::new().add_attribute("action", "list").add_event(event))
}

/// Buy a listed token at its price. Funds are split into platform fee, royalty
/// and seller proceeds, and the token is transferred to the buyer.
pub fn buy(deps: DepsMut, _env: Env, info: MessageInfo, collection: String, token_id: String) -> Result<Response, ContractError> {
    let collection = deps.api.addr_validate(&collection)?;
    let key = listing_key(&collection, &token_id);
    let listing = listings()
        .may_load(deps.storage, key.clone())?
        .ok_or_else(|| ContractError::NotListed {
            collection: collection.to_string(),
            token_id: token_id.clone(),
        })?;

    let paid = must_pay(&info, &listing.price.denom)?;
    if paid != listing.price.amount {
        return Err(ContractError::WrongAmount {
            sent: paid,
            expected: listing.price.amount,
        });
    }

    let config = CONFIG.load(deps.storage)?;
    let royalty = query_royalty(deps.as_ref(), &collection, listing.price.amount);
    let royalty_amount = royalty.as_ref().map_or(Uint128::zero(), |(_, amount)| *amount);
    let payout = compute_payout(listing.price.amount, config.platform_fee_bps, royalty_amount)?;

    let denom = listing.price.denom.clone();
    let mut msgs: Vec<BankMsg> = Vec::new();
    let pay = |to: String, amount: Uint128| BankMsg::Send {
        to_address: to,
        amount: vec![Coin {
            denom: denom.clone(),
            amount,
        }],
    };
    if let Some((addr, amount)) = &royalty {
        msgs.push(pay(addr.to_string(), *amount));
    }
    if !payout.platform_fee.is_zero() {
        msgs.push(pay(config.fee_recipient.to_string(), payout.platform_fee));
    }
    if !payout.seller.is_zero() {
        msgs.push(pay(listing.seller.to_string(), payout.seller));
    }

    let transfer = transfer_nft(collection.as_str(), info.sender.to_string(), token_id.clone())?;

    listings().remove(deps.storage, key)?;

    let event = Event::new("buy")
        .add_attribute("collection", collection)
        .add_attribute("token_id", token_id)
        .add_attribute("buyer", info.sender)
        .add_attribute("seller", listing.seller)
        .add_attribute("price", listing.price.to_string())
        .add_attribute("seller_proceeds", payout.seller)
        .add_attribute("royalty", payout.royalty)
        .add_attribute("platform_fee", payout.platform_fee);

    Ok(Response::new()
        .add_messages(msgs)
        .add_message(transfer)
        .add_attribute("action", "buy")
        .add_event(event))
}

/// Cancel a listing and return the token to its seller.
pub fn cancel_listing(deps: DepsMut, info: MessageInfo, collection: String, token_id: String) -> Result<Response, ContractError> {
    let collection = deps.api.addr_validate(&collection)?;
    let key = listing_key(&collection, &token_id);
    let listing = listings()
        .may_load(deps.storage, key.clone())?
        .ok_or_else(|| ContractError::NotListed {
            collection: collection.to_string(),
            token_id: token_id.clone(),
        })?;

    if info.sender != listing.seller {
        return Err(ContractError::Unauthorized);
    }

    listings().remove(deps.storage, key)?;

    let transfer = transfer_nft(collection.as_str(), listing.seller.to_string(), token_id.clone())?;

    let event = Event::new("cancel")
        .add_attribute("collection", collection)
        .add_attribute("token_id", token_id);
    Ok(Response::new()
        .add_message(transfer)
        .add_attribute("action", "cancel")
        .add_event(event))
}

/// Owner-only fee configuration update.
pub fn update_config(
    deps: DepsMut,
    info: MessageInfo,
    platform_fee_bps: Option<u64>,
    fee_recipient: Option<String>,
) -> Result<Response, ContractError> {
    cw_ownable::assert_owner(deps.storage, &info.sender)?;
    let mut config = CONFIG.load(deps.storage)?;

    if let Some(bps) = platform_fee_bps {
        validate_fee(bps)?;
        config.platform_fee_bps = bps;
    }
    if let Some(recipient) = fee_recipient {
        config.fee_recipient = deps.api.addr_validate(&recipient)?;
    }
    config.save(deps.storage)?;

    Ok(Response::new()
        .add_attribute("action", "update_config")
        .add_attribute("platform_fee_bps", config.platform_fee_bps.to_string())
        .add_attribute("fee_recipient", config.fee_recipient))
}
