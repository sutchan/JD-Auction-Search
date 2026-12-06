/* ============================================================
   演示数据（示例商品，非真实行情）
   字段对齐 src 的实现命名：currentPrice / startPrice / cappedPrice / bidCount / remainSec
   额外补充 category / brand / shop / keywords 用于演示多字段召回
   ============================================================ */
(function (w) {
  'use strict';

  var SEED = [
    ['iPhone 15 Pro Max 256GB 原色钛金属', 8999, 7999, 10999, 23, '📱', 'ongoing', '手机数码', 'Apple', ['旗舰', '钛金属']],
    ['MacBook Pro 14寸 M3 Pro 18GB 512GB', 17999, 15999, 19999, 0, '💻', 'upcoming', '电脑办公', 'Apple', ['旗舰', '轻薄']],
    ['AirPods Pro 2代 USB-C 主动降噪', 1899, 1699, 2099, 56, '🎧', 'ongoing', '影音娱乐', 'Apple', ['降噪', '无线']],
    ['Apple Watch Series 9 GPS 45mm', 3199, 2899, 3599, 31, '⌚', 'ongoing', '智能穿戴', 'Apple', ['健康', '运动']],
    ['PlayStation 5 Slim 轻薄版 1TB', 3899, 3499, 4299, 18, '🎮', 'ongoing', '游戏外设', 'Sony', ['主机', '游戏']],
    ['三星 Neo QLED 55英寸 4K智能电视', 7999, 6999, 8999, 0, '📺', 'upcoming', '家用电器', 'Samsung', ['电视', '4K']],
    ['Dyson V15 Detect 无线吸尘器', 4990, 4490, 5490, 41, '🌀', 'ongoing', '家用电器', 'Dyson', ['吸尘', '无线']],
    ['Nintendo Switch OLED 白色主机', 2099, 1899, 2299, 64, '🕹️', 'ongoing', '游戏外设', 'Nintendo', ['掌机', '游戏']],
    ['iPad Pro 12.9寸 M2芯片 256GB WiFi', 8499, 7699, 9299, 0, '📟', 'upcoming', '电脑办公', 'Apple', ['平板', '创作']],
    ['Bose QuietComfort 45 降噪耳机', 2299, 2099, 2499, 27, '🎧', 'ongoing', '影音娱乐', 'Bose', ['降噪', '耳机']],
    ['大疆 DJI Mini 4 Pro 航拍无人机', 4788, 4298, 5198, 15, '🚁', 'ongoing', '摄影摄像', 'DJI', ['航拍', '无人机']],
    ['小米 14 Ultra 16GB 512GB 黑色', 6499, 5799, 6999, 0, '📱', 'upcoming', '手机数码', 'Xiaomi', ['影像', '旗舰']],
    ['华为 Mate 60 Pro 12GB 512GB', 6999, 6299, 7499, 48, '📱', 'ongoing', '手机数码', 'HUAWEI', ['旗舰', '卫星通信']],
    ['索尼 WH-1000XM5 头戴降噪耳机', 2599, 2299, 2799, 52, '🎧', 'ongoing', '影音娱乐', 'Sony', ['降噪', '头戴']],
    ['LG C3 65英寸 OLED 4K电视', 10999, 9999, 11999, 0, '📺', 'upcoming', '家用电器', 'LG', ['电视', 'OLED']],
    ['罗技 MX Master 3S 无线鼠标', 699, 599, 799, 88, '🖱️', 'ongoing', '电脑办公', 'Logitech', ['无线', '办公']],
    ['机械键盘 Cherry 红轴 87键', 459, 399, 529, 73, '⌨️', 'ongoing', '电脑办公', 'Cherry', ['机械键盘', '87键']],
    ['英伟达 RTX 4070 Ti 显卡 12G', 5499, 4999, 5999, 21, '🎮', 'ongoing', '电脑办公', 'NVIDIA', ['显卡', '游戏']],
    ['AMD Ryzen 7 7800X3D 处理器', 2899, 2599, 3199, 0, '🔧', 'upcoming', '电脑办公', 'AMD', ['处理器', '游戏']],
    ['西部数据 2TB NVMe 固态硬盘', 899, 799, 999, 61, '💾', 'ongoing', '电脑办公', 'WD', ['固态', '存储']],
    ['佳能 EOS R6 II 微单机身', 15999, 14999, 16999, 0, '📷', 'upcoming', '摄影摄像', 'Canon', ['微单', '全画幅']],
    ['GoPro HERO12 运动相机', 2999, 2699, 3299, 29, '📹', 'ongoing', '摄影摄像', 'GoPro', ['运动相机', '防抖']],
    ['飞利浦 电动牙刷 钻石系列', 799, 699, 899, 95, '🪥', 'ongoing', '个护健康', 'Philips', ['电动牙刷', '声波']],
    ['戴森 吹风机 HD15 礼盒', 3299, 2999, 3599, 0, '💨', 'upcoming', '个护健康', 'Dyson', ['吹风机', '负离子']],
    ['Kindle Paperwhite 电子书', 1099, 999, 1199, 44, '📚', 'ongoing', '电脑办公', 'Amazon', ['阅读', '墨水屏']],
    ['任天堂 游戏卡带 塞尔达', 399, 349, 449, 77, '🎮', 'ongoing', '游戏外设', 'Nintendo', ['卡带', '塞尔达']],
    ['罗技 C920 高清摄像头', 499, 429, 569, 58, '📹', 'ongoing', '电脑办公', 'Logitech', ['摄像头', '直播']],
    ['小米 空气净化器 4 Pro', 1299, 1149, 1399, 0, '🌬️', 'upcoming', '智能家居', 'Xiaomi', ['净化', '除甲醛']],
    ['九阳 破壁料理机', 599, 519, 699, 83, '🥤', 'ongoing', '家用电器', 'Joyoung', ['破壁', '料理']],
    ['美的 变频空调 1.5匹', 2199, 1999, 2399, 25, '❄️', 'ongoing', '家用电器', 'Midea', ['空调', '变频']],
    ['海尔 对开门冰箱 540L', 3299, 2999, 3599, 0, '🧊', 'upcoming', '家用电器', 'Haier', ['冰箱', '对开门']],
    ['西门子 洗烘一体机 10kg', 4599, 4199, 4999, 14, '🌀', 'ongoing', '家用电器', 'Siemens', ['洗衣机', '烘干']],
    ['松下 电饭煲 4L 智能', 899, 799, 999, 0, '🍚', 'upcoming', '家用电器', 'Panasonic', ['电饭煲', 'IH']],
    ['联想 ThinkPad X1 Carbon', 12999, 11999, 13999, 0, '💻', 'upcoming', '电脑办公', 'Lenovo', ['商务本', '轻薄']],
    ['华硕 ROG 枪神 游戏本', 15999, 14999, 16999, 13, '💻', 'ongoing', '电脑办公', 'ASUS', ['游戏本', '高刷']],
    ['雷蛇 黑寡妇 V3 机械键盘', 799, 699, 899, 49, '⌨️', 'ongoing', '游戏外设', 'Razer', ['机械键盘', 'RGB']],
    ['森海塞尔 Momentum 4 耳机', 1999, 1799, 2199, 0, '🎧', 'upcoming', '影音娱乐', 'Sennheiser', ['降噪', '头戴']],
    ['JBL Charge 5 蓝牙音箱', 1099, 999, 1199, 57, '🔊', 'ongoing', '影音娱乐', 'JBL', ['蓝牙音箱', '防水']],
    ['Anker 充电宝 25600mAh', 399, 349, 449, 91, '🔋', 'ongoing', '手机数码', 'Anker', ['充电宝', '快充']],
    ['倍思 65W 氮化镓充电器', 199, 169, 249, 0, '🔌', 'upcoming', '手机数码', 'Baseus', ['充电器', '氮化镓']],
    ['绿联 雷电 4 扩展坞', 1299, 1149, 1399, 22, '🔗', 'ongoing', '电脑办公', 'UGREEN', ['扩展坞', '雷电4']],
    ['大疆 Osmo Pocket 3 口袋云台', 3499, 3199, 3799, 0, '🎥', 'upcoming', '摄影摄像', 'DJI', ['云台', 'Vlog']],
    ['萤石 监控摄像头 C8', 549, 479, 629, 63, '📷', 'ongoing', '智能家居', 'EZVIZ', ['监控', '夜视']],
    ['科沃斯 扫地机器人 T20', 2999, 2699, 3299, 28, '🤖', 'ongoing', '智能家居', 'ECOVACS', ['扫地机', '自清洁']],
    ['石头 洗地机 A10', 2499, 2249, 2699, 0, '🧹', 'upcoming', '智能家居', 'Roborock', ['洗地机', '无线']],
    ['添可 智能拖把芙万', 1899, 1699, 2099, 46, '🧽', 'ongoing', '智能家居', 'Tineco', ['洗地机', '智能']],
    ['极米 H6 投影仪 4K', 5499, 4999, 5999, 0, '📽️', 'upcoming', '影音娱乐', 'XGIMI', ['投影', '4K']],
    ['坚果 N1S Ultra 激光投影', 6499, 5999, 6999, 12, '📽️', 'ongoing', '影音娱乐', 'JMGO', ['投影', '激光']],
    ['小猿 学练机 10.3寸', 2899, 2599, 3199, 0, '📝', 'upcoming', '学习设备', '猿辅导', ['学习机', '墨水屏']],
    ['步步高 学习机 S7', 3999, 3599, 4399, 18, '📘', 'ongoing', '学习设备', '步步高', ['学习机', '点读']],
    ['科大讯飞 翻译机 4.0', 2999, 2699, 3299, 0, '🗣️', 'upcoming', '学习设备', 'iFLYTEK', ['翻译', '离线']],
    ['华为 MatePad Pro 13.2', 5199, 4699, 5699, 15, '📱', 'ongoing', '电脑办公', 'HUAWEI', ['平板', '鸿蒙']],
    ['OPPO Find N3 折叠屏', 8999, 8299, 9499, 0, '📱', 'upcoming', '手机数码', 'OPPO', ['折叠屏', '影像']],
    ['vivo X100 Pro 影像旗舰', 5499, 4999, 5999, 38, '📱', 'ongoing', '手机数码', 'vivo', ['影像', '旗舰']],
    ['一加 12 16GB 1TB', 4799, 4399, 5199, 0, '📱', 'upcoming', '手机数码', 'OnePlus', ['旗舰', '性能']],
    ['Redmi K70 至尊版', 2599, 2299, 2899, 71, '📱', 'ongoing', '手机数码', 'Redmi', ['性价比', '性能']],
    ['真我 GT5 Pro 性能旗舰', 3299, 2999, 3599, 0, '📱', 'upcoming', '手机数码', 'realme', ['性能', '快充']],
    ['iQOO 12 电竞手机', 3999, 3699, 4299, 19, '📱', 'ongoing', '手机数码', 'iQOO', ['电竞', '性能']],
    ['荣耀 Magic6 Pro', 5699, 5199, 6199, 0, '📱', 'upcoming', '手机数码', 'HONOR', ['旗舰', '影像']],
    ['三星 Galaxy S24 Ultra', 9699, 8999, 10299, 11, '📱', 'ongoing', '手机数码', 'Samsung', ['旗舰', '手写笔']],
    ['摩托罗拉 razr 40 折叠', 3999, 3599, 4399, 0, '📱', 'upcoming', '手机数码', 'Motorola', ['折叠', '小折叠']],
    ['魅族 21 Pro 旗舰', 4399, 3999, 4799, 29, '📱', 'ongoing', '手机数码', 'MEIZU', ['旗舰', 'Flyme']]
  ];

  var PRODUCTS = SEED.map(function (row, i) {
    var name = row[0];
    var currentPrice = row[1];
    var startPrice = row[2];
    var cappedPrice = row[3];
    var bidCount = row[4];
    var icon = row[5];
    var status = row[6];
    var category = row[7];
    var brand = row[8];
    var keywords = row[9];

    /* 倒计时：有出价 → 4 小时内结束；无出价 → 4~24 小时内开始 */
    var span = bidCount > 0 ? 4 : 24;
    var remainSec = Math.floor(span * 3600 * (0.2 + 0.8 * ((i % 7) / 7))) + (i * 37 % 60);

    return {
      id: i + 1,
      name: name,
      currentPrice: currentPrice,
      startPrice: startPrice,
      cappedPrice: cappedPrice,
      bidCount: bidCount,
      icon: icon,
      status: status,
      category: category,
      brand: brand,
      shop: brand + ' 京东自营旗舰店',
      keywords: keywords,
      remainSec: remainSec
    };
  });

  w.JDS.DATA = {
    PRODUCTS: PRODUCTS,
    SUGGEST: ['降噪', '折叠屏', '游戏本', '投影']
  };
})(window);
