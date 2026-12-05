// JD-Auction-Search/scripts/smoke/suites/hint.js v1.6.25
// 4.12：加载提示按真实状态显示（isLoading / _allLoaded / 聚合计数）
const H = require('../harness');
const { createEnv } = require('../dom-env');

module.exports = async function runHintSuite() {
  const { NS } = createEnv();
  const { ok } = H;
  const enhancer = NS.JDSContent.AuctionSearchEnhancer;
  const JDSUI = NS.JDSUI;
  enhancer.init();

  console.log('\n[4.12] 加载提示真实状态');
  const base = [
    { id: 1, name: '提示商品1', url: 'https://1paipai.jd.com/auction-detail/1' },
    { id: 2, name: '提示商品2', url: 'https://1paipai.jd.com/auction-detail/2' }
  ];
  JDSUI.showResults(base, '提示词');
  enhancer.state.searchMode = true;
  enhancer.state.keyword = '提示';
  enhancer.state.products = base;
  enhancer.state.isLoading = false;
  enhancer.state._allLoaded = false;
  enhancer._loadRetries = 3;
  enhancer._applyFilterAndUpdate();
  const hint = JDSUI.resultsRoot.querySelector('#jds-loading-hint');
  ok('加载停止后集成路径隐藏继续加载: ' + (hint.hidden === true));

  enhancer.state.isLoading = true;
  enhancer._syncLoadingHint();
  ok('真实加载中显示提示且计数正确: ' + (hint.hidden === false &&
    hint.textContent.indexOf('2') >= 0));

  enhancer.state.products = [...base, { id: 3, name: '提示商品3', url: 'https://1paipai.jd.com/auction-detail/3' }];
  enhancer._syncLoadingHint();
  ok('提示计数随真实聚合数更新: ' + (hint.textContent.indexOf('3') >= 0));

  enhancer.state._allLoaded = true;
  enhancer._syncLoadingHint();
  ok('全量完成后隐藏加载提示: ' + (hint.hidden === true));

  enhancer.destroy();
};
