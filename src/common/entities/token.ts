import { Address, BigDecimal, BigInt, Bytes, ethereum, log } from "@graphprotocol/graph-ts";
import { NetworkConfigs } from "../../../configurations/configure";
import { ERC20 } from "../../../generated/Factory/ERC20";
import {
  LiquidityPool,
  Token,
  _TokenWhitelist,
  _TokenWhitelistSymbol,
} from "../../../generated/schema";
import {
  DEFAULT_DECIMALS,
  Network,
  BIGDECIMAL_ZERO,
  BIGINT_ZERO,
  INT_ONE,
  INT_ZERO,
  BIGINT_TEN,
  ZERO_ADDRESS,
} from "../constants";
import {
  findUSDPricePerToken,
  sqrtPriceX96ToTokenPrices,
  sqrtPriceX96TokenPrice,
  sqrtPriceX96USDPrice,
} from "../price/price";
import { calculateETHPrice, calculatePrices, getLiquidityPoolAmounts } from "./pool";
import { Pool } from "../../../generated/Factory/Pool";

export function getOrCreateToken(
  event: ethereum.Event,
  address: string,
  getNewPrice: boolean = true
): Token {
  let token = Token.load(address);
  if (!token) {
    token = new Token(address);
    const erc20Contract = ERC20.bind(Address.fromString(address));
    const decimals = erc20Contract.try_decimals();
    // Using try_cause some values might be missing
    const name = erc20Contract.try_name();
    const symbol = erc20Contract.try_symbol();
    // TODO: add overrides for name and symbol
    token.decimals = decimals.reverted ? DEFAULT_DECIMALS : decimals.value;
    token.name = name.reverted ? "" : name.value;
    token.symbol = symbol.reverted ? "" : symbol.value;
    if (
      token.id == NetworkConfigs.getReferenceToken()
    ) {
      token.name = "WETH";
      token.symbol = "WETH";
      token.decimals = DEFAULT_DECIMALS;
    }
    token.lastPriceUSD = BIGDECIMAL_ZERO;
    token.lastPriceETH = BIGDECIMAL_ZERO;
    token.lastPriceBlockNumber = BIGINT_ZERO;

    token._totalSupply = BIGINT_ZERO;
    token._totalValueLockedUSD = BIGDECIMAL_ZERO;
    token._totalValueLockedETH = BIGDECIMAL_ZERO;
    token._largeTVLImpactBuffer = 0;
    token._largePriceChangeBuffer = 0;
    token._ethPricePool = "";

    // Fixing token fields that did not return proper values from contract
    // Manually coded in when necessary
    token = fixTokenFields(token);

    token.save();
  }

  if (
    token.lastPriceBlockNumber &&
    event.block.number.minus(token.lastPriceBlockNumber!).gt(BIGINT_TEN) &&
    getNewPrice
  ) {
    const newPrice = findUSDPricePerToken(event, token);

    token.lastPriceUSD = newPrice;
    token.lastPriceBlockNumber = event.block.number;
    token.save();
  }
  //TODO change for mainnet
  if(getNewPrice){
      let ethPool = token._ethPricePool;
      let sqrtPriceX96 = BIGINT_ZERO;
      if(ethPool != "")
      {
      let poolContract = Pool.bind(Address.fromString(ethPool))
      let slot0 = poolContract.try_slot0()
      if(!slot0.reverted){
        sqrtPriceX96 = slot0.value.getSqrtPriceX96()
      }
      }
   
    if(token.id  == NetworkConfigs.getReferenceToken()){
      token.lastPriceETH = BigDecimal.fromString("1");
      // let pool = LiquidityPool.load(ethPool);
      //   if(pool){
      //     if(sqrtPriceX96 != BIGINT_ZERO)
      //       token.lastPriceUSD = sqrtPriceX96USDPrice(sqrtPriceX96,Token.load(pool.inputTokens[0])!,Token.load(pool.inputTokens[1])!)
      //   }
    }else {
      let ethPool = token._ethPricePool;
      if(ethPool != "")
      {
        let pool = LiquidityPool.load(ethPool);
        if(pool){
          if(sqrtPriceX96 != BIGINT_ZERO){
            let prices =calculatePrices(Token.load(pool.inputTokens[0])!,Token.load(pool.inputTokens[1])!, sqrtPriceX96);
            log.warning("Pool - {} - SqrtPriceX96 - {} - tokenprice - {} - UsdPrice - {} - getOrCreateToken", [pool.name!, sqrtPriceX96.toString(),prices[0].toString(), prices[1].toString()])
            token.lastPriceETH = prices[0];
            if(token.id != NetworkConfigs.getStableCoins()[0])
              token.lastPriceUSD = prices[1];
          }
          
        }
      }
    token.save()
  }
  }


  return token as Token;
}

export function getOrCreateLPToken(
  tokenAddress: string,
  token0: Token,
  token1: Token
): Token {
  let token = Token.load(tokenAddress);
  // fetch info if null
  if (token === null) {
    token = new Token(tokenAddress);
    token.symbol = token0.name + "/" + token1.name;
    token.name = token0.name + "/" + token1.name + " LP";
    token.decimals = DEFAULT_DECIMALS;
    token.save();
  }
  return token;
}

export function getOrCreateTokenWhitelist(
  tokenAddress: string
): _TokenWhitelist {
  let tokenTracker = _TokenWhitelist.load(tokenAddress);
  // fetch info if null
  if (!tokenTracker) {
    tokenTracker = new _TokenWhitelist(tokenAddress);

    tokenTracker.whitelistPools = [];
    tokenTracker.save();
  }

  return tokenTracker;
}

function formatTokenSymbol(tokenSymbol: string): string {
  return tokenSymbol.replace(" ", "").toLowerCase();
}

export function getOrCreateTokenWhitelistSymbol(
  tokenSymbol: string,
  tokenAddress: string
): _TokenWhitelistSymbol {
  // Strip and lowercase token symbol
  const formattedTokenSymbol = formatTokenSymbol(tokenSymbol);
  let tokenWhitelistSymbol = _TokenWhitelistSymbol.load(formattedTokenSymbol);
  // fetch info if null
  if (!tokenWhitelistSymbol) {
    tokenWhitelistSymbol = new _TokenWhitelistSymbol(formattedTokenSymbol);
    tokenWhitelistSymbol.address = Address.fromString(tokenAddress);
    tokenWhitelistSymbol.save();
  }

  return tokenWhitelistSymbol;
}

export function isFakeWhitelistToken(token: Token): boolean {
  const formattedTokenSymbol = formatTokenSymbol(token.symbol);
  const tokenWhitelistSymbol = _TokenWhitelistSymbol.load(formattedTokenSymbol);
  if (tokenWhitelistSymbol && tokenWhitelistSymbol.address.toHexString() != token.id) {
    return true;
  }
  return false;
}

// These whiteslists are used to track what pools the tokens are a part of. Used in price calculations.
export function updateTokenWhitelists(
  token0: Token,
  token1: Token,
  poolAddress: string
): void {
  // update white listed pools
  if (NetworkConfigs.getWhitelistTokens().includes(token0.id)) {
    const tokenWhitelist1 = getOrCreateTokenWhitelist(token1.id);
    const tokenWhitelistSymbol0 = getOrCreateTokenWhitelistSymbol(
      token0.symbol,
      token0.id
    );

    const newPools = tokenWhitelist1.whitelistPools;
    newPools.push(poolAddress);
    tokenWhitelist1.whitelistPools = newPools;
    tokenWhitelist1.save();
    tokenWhitelistSymbol0.save();
  }

  if (NetworkConfigs.getWhitelistTokens().includes(token1.id)) {
    const tokenWhitelist0 = getOrCreateTokenWhitelist(token0.id);
    const tokenWhitelistSymbol1 = getOrCreateTokenWhitelistSymbol(
      token1.symbol,
      token1.id
    );

    const newPools = tokenWhitelist0.whitelistPools;
    newPools.push(poolAddress);
    tokenWhitelist0.whitelistPools = newPools;
    tokenWhitelist0.save();
    tokenWhitelistSymbol1.save();
  }
}

export function updateTokenPrices(
  event: ethereum.Event,
  sqrtPriceX96: BigInt,
  poolName: string
): void {
  const poolAmounts = getLiquidityPoolAmounts(event.address.toHexString())!;
  const token0 = getOrCreateToken(
    event,
    poolAmounts.inputTokens[INT_ZERO],
    false
  );
  const token1 = getOrCreateToken(
    event,
    poolAmounts.inputTokens[INT_ONE],
    false
  );
  let sqrtPriceX96Actual = sqrtPriceX96;
  let prices = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  if (token0.id == NetworkConfigs.getReferenceToken()) {
    if (token1._ethPricePool == event.address.toHexString()) {
      prices = calculatePrices(token0, token1, sqrtPriceX96Actual);

      poolAmounts.tokenPrices = sqrtPriceX96ToTokenPrices(
        sqrtPriceX96,
        token0 as Token,
        token1 as Token
      );
    } else {
      let poolContract = Pool.bind(Address.fromString(token1._ethPricePool));
      let slot0 = poolContract.try_slot0();
      if (!slot0.reverted) {
        sqrtPriceX96Actual = slot0.value.getSqrtPriceX96();
        prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
      }
    }
    if (token1.id == NetworkConfigs.getStableCoins()[0]) {
      token0.lastPriceUSD = prices[1];
      token1.lastPriceETH = prices[0];
    } else {
      token1.lastPriceUSD = prices[1];
      token1.lastPriceETH = prices[0];
    }
  } else if (token1.id == NetworkConfigs.getReferenceToken()) {
    if (token0._ethPricePool == event.address.toHexString()) {
      prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
    } else {
      let poolContract = Pool.bind(Address.fromString(token0._ethPricePool));
      let slot0 = poolContract.try_slot0();
      if (!slot0.reverted) {
        sqrtPriceX96Actual = slot0.value.getSqrtPriceX96();
        prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
      }
    }
    if (token0.id == NetworkConfigs.getStableCoins()[0]) {
      token1.lastPriceUSD = prices[1];
      token0.lastPriceETH = prices[0];
    } else {
      token0.lastPriceUSD = prices[1];
      token0.lastPriceETH = prices[0];
    }
  }
  log.warning(
    "Pool - {} - SqrtPriceX96 - {} - tokenprice - {} - UsdPrice - {} - SWAP",
    [
      poolName,
      sqrtPriceX96Actual.toString(),
      prices[0].toString(),
      prices[1].toString(),
    ]
  );

  poolAmounts.tokenPrices = sqrtPriceX96ToTokenPrices(
    sqrtPriceX96Actual,
    token0 as Token,
    token1 as Token
  );

  token0.save();
  token1.save();
  poolAmounts.save();
}

function fixTokenFields(token: Token): Token {
  // Arbitrum
  if (
    token.id ==
        NetworkConfigs.getReferenceToken()
  ) {
    token.name = "WETH";
    token.symbol = "WETH";
    token.decimals = DEFAULT_DECIMALS;
  }

  if (
    token.id ==
      
        "0xff970a61a04b1ca14834a43f5de4533ebddb5cc8".toLowerCase()
       &&
    NetworkConfigs.getNetwork() == Network.ARBITRUM_ONE
  ) {
    token.name = "USDC";
    token.symbol = "USDC";
  }

  if (
    token.id ==
     
        "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9".toLowerCase()
       &&
    NetworkConfigs.getNetwork() == Network.ARBITRUM_ONE
  ) {
    token.name = "USDT";
    token.symbol = "USDT";
  }

  return token;
}
