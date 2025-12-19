import {
  BigDecimal,
  log,
  ethereum,
  Address,
  BigInt,
} from "@graphprotocol/graph-ts";
import {
  LiquidityPool,
  _LiquidityPoolAmount,
  LiquidityPoolFee,
  _HelperStore,
  Token,
} from "../../../generated/schema";
import {
  BIGDECIMAL_ZERO,
  BIGINT_ZERO,
  BIGDECIMAL_FIFTY,
  INT_ONE,
  INT_ZERO,
  LiquidityPoolFeeType,
  TokenType,
  BIGDECIMAL_ONE,
  FeeSwitch,
} from "../constants";
import {  convertFeeToPercent, convertTokenToDecimal} from "../utils/utils";
import { getOrCreateProtocol } from "./protocol";
import { getOrCreateToken, updateTokenWhitelists } from "./token";
import { Pool as PoolTemplate } from "../../../generated/templates";
import { NetworkConfigs } from "../../../configurations/configure";
import { Pool } from "../../../generated/Factory/Pool";
import {  sqrtPriceX96TokenPrice, sqrtPriceX96USDPrice } from "../price/price";

// Create a liquidity pool from pairCreated event.
export function createLiquidityPool(
  event: ethereum.Event,
  poolAddress: Address,
  token0Address: Address,
  token1Address: Address,
  fees: i32
): void {
  const protocol = getOrCreateProtocol();

  // create the tokens and tokentracker
  const token0 = getOrCreateToken(event, token0Address.toHexString(), false);
  const token1 = getOrCreateToken(event, token1Address.toHexString(), false);

  updateTokenWhitelists(token0, token1, poolAddress.toHexString());

  const pool = new LiquidityPool(poolAddress.toHexString());
  const poolAmounts = new _LiquidityPoolAmount(poolAddress.toHexString());

  pool.protocol = protocol.id;
  pool.name =
    protocol.name +
    " " +
    token0.name +
    "/" +
    token1.name +
    " " +
    convertFeeToPercent(fees).toString() +
    "%";
  pool.symbol = token0.name + "/" + token1.name;
  pool.inputTokens = [token0.id, token1.id];
  pool.inputTokenWeights = [BIGDECIMAL_FIFTY, BIGDECIMAL_FIFTY];

  pool.fees = createPoolFees(poolAddress.toHexString(), fees);
  pool.isSingleSided = false;
  pool.createdTimestamp = event.block.timestamp;
  pool.createdBlockNumber = event.block.number;

  pool.liquidityToken = null;
  pool.liquidityTokenType = TokenType.MULTIPLE;

  pool.totalValueLockedUSD = BIGDECIMAL_ZERO;
  pool.totalValueLockedETH = BIGDECIMAL_ZERO;
  pool.totalLiquidity = BIGINT_ZERO;
  pool.totalLiquidityUSD = BIGDECIMAL_ZERO;
  pool.totalLiquidityETH = BIGDECIMAL_ZERO;
  pool.activeLiquidity = BIGINT_ZERO;
  pool.activeLiquidityUSD = BIGDECIMAL_ZERO;
  pool.activeLiquidityETH = BIGDECIMAL_ZERO;

  pool.inputTokenBalances = [BIGINT_ZERO, BIGINT_ZERO];
  pool.inputTokenBalancesUSD = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  pool.inputTokenBalancesETH = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];

  pool.cumulativeVolumeUSD = BIGDECIMAL_ZERO;
  pool.cumulativeVolumeETH = BIGDECIMAL_ZERO;
  pool.cumulativeVolumeByTokenAmount = [BIGINT_ZERO, BIGINT_ZERO];
  pool.cumulativeVolumeByTokenUSD = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  pool.cumulativeVolumeByTokenETH = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];

  pool.cumulativeSupplySideRevenueUSD = BIGDECIMAL_ZERO;
  pool.cumulativeProtocolSideRevenueUSD = BIGDECIMAL_ZERO;
  pool.cumulativeTotalRevenueUSD = BIGDECIMAL_ZERO;

  pool.cumulativeSupplySideRevenueETH = BIGDECIMAL_ZERO;
  pool.cumulativeProtocolSideRevenueETH = BIGDECIMAL_ZERO;
  pool.cumulativeTotalRevenueETH = BIGDECIMAL_ZERO;

  pool.uncollectedProtocolSideTokenAmounts = [BIGINT_ZERO, BIGINT_ZERO];
  pool.uncollectedProtocolSideValuesUSD = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  pool.uncollectedProtocolSideValuesETH = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  pool.uncollectedSupplySideTokenAmounts = [BIGINT_ZERO, BIGINT_ZERO];
  pool.uncollectedSupplySideValuesUSD = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  pool.uncollectedSupplySideValuesETH = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];

  pool.cumulativeDepositCount = INT_ZERO;
  pool.cumulativeWithdrawCount = INT_ZERO;
  pool.cumulativeSwapCount = INT_ZERO;

  pool.positionCount = INT_ZERO;
  pool.openPositionCount = INT_ZERO;
  pool.closedPositionCount = INT_ZERO;

  pool.lastSnapshotDayID = INT_ZERO;
  pool.lastSnapshotHourID = INT_ZERO;
  pool.lastUpdateBlockNumber = event.block.number;
  pool.lastUpdateTimestamp = event.block.timestamp;

  poolAmounts.inputTokens = [token0.id, token1.id];
  poolAmounts.inputTokenBalances = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  poolAmounts.tokenPrices = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];

  // Used to track the number of deposits in a liquidity pool
  const poolDeposits = new _HelperStore(poolAddress.toHexString());
  poolDeposits.valueInt = INT_ZERO;

  protocol.totalPoolCount = protocol.totalPoolCount + INT_ONE;

  // Create and track the newly created pool contract based on the template specified in the subgraph.yaml file.
  PoolTemplate.create(poolAddress);

  protocol.save();
  pool.save();
  poolAmounts.save();
  
 
  
 

  token0.save();
  token1.save();
  poolDeposits.save();

   //TODO change this for mainnet
  // if(token0.id == NetworkConfigs.getReferenceToken()){
  //   token0.lastPriceETH = BigDecimal.fromString("1");
  // }else {
  //   let ethPricePool = token0._ethPricePool
  //   if(ethPricePool == "")
  //   {
  //     token0._ethPricePool = poolAddress.toHexString();
  //     let prices =calculateETHPrice(token0, token1, pool);
  //     token0.lastPriceETH = prices[0];
  //     if(token0.id == NetworkConfigs.getStableCoins()[0])
  //       token1.lastPriceUSD = prices[1];
  //     else
  //       token0.lastPriceUSD = prices[1];
  //   }
  //   else if(ethPricePool){
  //     let prices = calculateETHPrice(token0, token1, getLiquidityPool(ethPricePool)!);
  //     token0.lastPriceETH = prices[0];
  //     if(token0.id == NetworkConfigs.getStableCoins()[0])
  //       token1.lastPriceUSD = prices[1];
  //     else
  //       token0.lastPriceUSD = prices[1];
  //   }
   
  // }

  // if(token1.id == NetworkConfigs.getReferenceToken()){
  //   token1.lastPriceETH = BigDecimal.fromString("1");
  // }else {
  //   let ethPricePool = token1._ethPricePool
  //   if(ethPricePool == ""){
  //     token1._ethPricePool = poolAddress.toHexString();
  //     let prices =calculateETHPrice(token0, token1,pool);
  //     token1.lastPriceETH = prices[0];
  //     if(token1.id == NetworkConfigs.getStableCoins()[0])
  //       token0.lastPriceUSD = prices[1];
  //     else
  //       token1.lastPriceUSD = prices[1];
  //   }
  //   else if(ethPricePool) {
  //     let prices =calculateETHPrice(token0, token1,getLiquidityPool(ethPricePool)!);
  //     token1.lastPriceETH = prices[0];
  //     if(token1.id == NetworkConfigs.getStableCoins()[0])
  //       token0.lastPriceUSD = prices[1];
  //     else
  //       token1.lastPriceUSD = prices[1];
  //   }
   
  // }
  token0.save()
  token1.save()
  
}

export function calculateETHLocked( pool: LiquidityPool): void {
    let tokens = pool.inputTokens;
    let tokenAmount = BIGDECIMAL_ZERO;
    let wethAmount = BIGDECIMAL_ZERO;
    if(tokens[0] == NetworkConfigs.getReferenceToken()){
      wethAmount = pool.inputTokenBalancesETH[0];
      tokenAmount = pool.inputTokenBalancesETH[1];
    } else if (tokens[1] == NetworkConfigs.getReferenceToken()){
      wethAmount = pool.inputTokenBalancesETH[1];
      tokenAmount = pool.inputTokenBalancesETH[0];
    } else {
      return
    }
    
   
      pool.totalValueLockedETH = wethAmount.plus(tokenAmount);
      pool.save()
    
    
  
}

export function calculateETHPrice( token0: Token, token1: Token, pool: LiquidityPool): BigDecimal[] {
    let poolContract = Pool.bind(Address.fromString(pool.id))
    let slot0 = poolContract.try_slot0()
    let price = BigDecimal.fromString("0");
    let usdPrice = BigDecimal.fromString("0");
    let poolNameOut = "";
    let poolName = pool.name
    if(poolName){
      poolNameOut = poolName;
    }
    if(!slot0.reverted
       ){
    
       
      let sqrtPriceX96 = slot0.value.getSqrtPriceX96()
      price = sqrtPriceX96TokenPrice(sqrtPriceX96, token0, token1);
      if(token0.id == NetworkConfigs.getStableCoins()[0] || token1.id == NetworkConfigs.getStableCoins()[0])
        usdPrice = sqrtPriceX96USDPrice(sqrtPriceX96, token0, token1);
      else
        usdPrice = Token.load(NetworkConfigs.getReferenceToken())!.lastPriceUSD!.times(price)
      log.warning("Pool - {} - SqrtPriceX96 - {} - tokenprice - {} - UsdPrice - {} - CalcEthPrice", [poolNameOut, sqrtPriceX96.toString(),price.toString(), usdPrice.toString()])
      return [price, usdPrice];
       
    }

  
  return [price, usdPrice];
}

export function calculatePrices( token0: Token, token1: Token, sqrtPriceX96: BigInt): BigDecimal[] {
  let price = BigDecimal.fromString("0");
  let usdPrice = BigDecimal.fromString("0");
    price = sqrtPriceX96TokenPrice(sqrtPriceX96, token0, token1);
    if(token0.id == NetworkConfigs.getStableCoins()[0] || token1.id == NetworkConfigs.getStableCoins()[0]){
      usdPrice = sqrtPriceX96USDPrice(sqrtPriceX96, token0, token1);
    }else{
      usdPrice = Token.load(NetworkConfigs.getReferenceToken())!.lastPriceUSD!.times(price)}
      
    return [price, usdPrice];
    
}

// create pool fee entities based on the fee structure received from pairCreated event.
export function createPoolFees(poolAddress: string, fee: i64): string[] {
  const tradingFeePercentage = convertFeeToPercent(fee);
  // Trading Fee
  const poolTradingFee = new LiquidityPoolFee(
    "trading-fee-".concat(poolAddress)
  );
  poolTradingFee.feeType = LiquidityPoolFeeType.FIXED_TRADING_FEE;
  poolTradingFee.feePercentage = tradingFeePercentage;

  // LP Fee
  const poolLpFee = new LiquidityPoolFee(
    "xlp-fee-".concat(poolAddress)
  );
  poolLpFee.feeType = LiquidityPoolFeeType.FIXED_LP_FEE;
  poolLpFee.feePercentage =
    NetworkConfigs.getProtocolFeeOnOff() == FeeSwitch.ON
      ? BIGDECIMAL_ONE.minus(
          NetworkConfigs.getInitialProtocolFeeProportion(fee)
        ).times(tradingFeePercentage)
      : tradingFeePercentage;

  // Protocol Fee
  const poolProtocolFee = new LiquidityPoolFee(
    "xprotocol-fee-".concat(poolAddress)
  );
  poolProtocolFee.feeType = LiquidityPoolFeeType.FIXED_PROTOCOL_FEE;
  poolProtocolFee.feePercentage =
    NetworkConfigs.getProtocolFeeOnOff() == FeeSwitch.ON
      ? NetworkConfigs.getInitialProtocolFeeProportion(fee).times(
          tradingFeePercentage
        )
      : BIGDECIMAL_ZERO;

  poolLpFee.save();
  poolProtocolFee.save();
  poolTradingFee.save();

  return [poolLpFee.id, poolProtocolFee.id, poolTradingFee.id];
}

export function getLiquidityPool(poolAddress: string): LiquidityPool | null {
  return LiquidityPool.load(poolAddress);
}

// Updated protocol fees if specified by SetFeeProtocol event
export function updateProtocolFees(
  poolAddress: string,
  feeProtocol: BigInt
): void {
  const poolTradingFee = getLiquidityPoolFee(
    "trading-fee-".concat(poolAddress)
  );
  const poolLpFee = getLiquidityPoolFee(
    "xlp-fee-".concat(poolAddress)
  );
  const poolProtocolFee = getLiquidityPoolFee(
    "xprotocol-fee-".concat(poolAddress)
  );

  // Value5 is the feeProtocol variabe in the slot0 struct of the pool contract
  const protocolFeeProportion =
    NetworkConfigs.getProtocolFeeProportion(feeProtocol);

  // Update protocol and trading fees for this pool
  poolLpFee.feePercentage = poolTradingFee.feePercentage!.times(
    BIGDECIMAL_ONE.minus(protocolFeeProportion)
  );
  poolProtocolFee.feePercentage = poolTradingFee.feePercentage!.times(
    protocolFeeProportion
  );

  poolLpFee.save();
  poolProtocolFee.save();
}

export function getLiquidityPoolAmounts(
  poolAddress: string
): _LiquidityPoolAmount | null {
  return _LiquidityPoolAmount.load(poolAddress);
}

export function getLiquidityPoolFee(id: string): LiquidityPoolFee {
  return LiquidityPoolFee.load(id)!;
}

export function getTradingFee(poolAddress: string): BigDecimal {
  const feeId = "trading-fee-".concat(poolAddress);
  const fee = LiquidityPoolFee.load(feeId);
  if (fee === null) {
    log.warning(
      "LiquidityPoolFee not found for pool: {} ",
      [poolAddress]
    );
    return BIGDECIMAL_ZERO;
  }
  return fee.feePercentage!;
}

// Get amounts in USD given a list of amounts and a pool
export function getAmountUSD(
  event: ethereum.Event,
  pool: LiquidityPool,
  amounts: BigInt[]
): BigDecimal[] {
  const amountsUSD: BigDecimal[] = [];
  for (let i = 0; i < amounts.length; i++) {
    const token = getOrCreateToken(event, pool.inputTokens[i], false);
    amountsUSD.push(
      convertTokenToDecimal(amounts[i], token.decimals).times(
        token.lastPriceUSD!
      )
    );
  }
  return amountsUSD;
}

export function getAmountETH(
  event: ethereum.Event,
  pool: LiquidityPool,
  amounts: BigInt[]
): BigDecimal[] {
  const amountsETH: BigDecimal[] = [];
  for (let i = 0; i < amounts.length; i++) {
    const token = getOrCreateToken(event, pool.inputTokens[i], false);
    amountsETH.push(
      convertTokenToDecimal(amounts[i], token.decimals).times(
        token.lastPriceETH!
      )
    );
  }
  return amountsETH;
}
