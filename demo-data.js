const place = (id, name, englishName, lat, lon) => ({
  id, name, en: { name: englishName }, lat, lon
});

export const provinces = [
  place('guangdong', '广东省', 'Guangdong', 23.40, 113.63),
  place('fujian', '福建省', 'Fujian', 26.16, 118.29),
  place('zhejiang', '浙江省', 'Zhejiang', 29.23, 120.10),
  place('jiangsu', '江苏省', 'Jiangsu', 32.96, 119.35),
  place('shandong', '山东省', 'Shandong', 36.53, 118.14),
  place('sichuan', '四川省', 'Sichuan', 30.65, 104.05)
];

const city = (provinceId, ...location) => ({ ...place(...location), provinceId });

export const cities = [
  city('guangdong', 'foshan', '佛山', 'Foshan', 23.021, 113.121),
  city('guangdong', 'shenzhen', '深圳', 'Shenzhen', 22.543, 114.057),
  city('guangdong', 'dongguan', '东莞', 'Dongguan', 23.020, 113.751),
  city('guangdong', 'guangzhou', '广州', 'Guangzhou', 23.160, 113.319),
  city('fujian', 'xiamen', '厦门', 'Xiamen', 24.479, 118.089),
  city('zhejiang', 'hangzhou', '杭州', 'Hangzhou', 30.274, 120.155),
  city('zhejiang', 'ningbo', '宁波', 'Ningbo', 29.868, 121.544),
  city('jiangsu', 'suzhou', '苏州', 'Suzhou', 31.299, 120.585),
  city('jiangsu', 'nanjing', '南京', 'Nanjing', 32.060, 118.797),
  city('shandong', 'qingdao', '青岛', 'Qingdao', 36.067, 120.383),
  city('sichuan', 'chengdu', '成都', 'Chengdu', 30.573, 104.067)
];

export const countries = [
  place('US', '美国', 'United States', 37.39, -122.08),
  place('GB', '英国', 'United Kingdom', 51.51, -0.13),
  place('DE', '德国', 'Germany', 52.52, 13.40),
  place('SG', '新加坡', 'Singapore', 1.35, 103.82),
  place('CN', '中国', 'China', 23.13, 113.27)
];

export const overseasCities = [
  ['new-york', '纽约', 'New York', 40.713, -74.006, 'US', '美国', 'United States'],
  ['los-angeles', '洛杉矶', 'Los Angeles', 34.052, -118.244, 'US', '美国', 'United States'],
  ['toronto', '多伦多', 'Toronto', 43.653, -79.383, 'CA', '加拿大', 'Canada'],
  ['mexico-city', '墨西哥城', 'Mexico City', 19.433, -99.133, 'MX', '墨西哥', 'Mexico'],
  ['london', '伦敦', 'London', 51.507, -.128, 'GB', '英国', 'United Kingdom'],
  ['berlin', '柏林', 'Berlin', 52.520, 13.405, 'DE', '德国', 'Germany'],
  ['paris', '巴黎', 'Paris', 48.857, 2.352, 'FR', '法国', 'France'],
  ['dubai', '迪拜', 'Dubai', 25.205, 55.271, 'AE', '阿联酋', 'United Arab Emirates'],
  ['singapore', '新加坡', 'Singapore', 1.352, 103.820, 'SG', '新加坡', 'Singapore'],
  ['ho-chi-minh-city', '胡志明市', 'Ho Chi Minh City', 10.823, 106.630, 'VN', '越南', 'Vietnam'],
  ['tokyo', '东京', 'Tokyo', 35.676, 139.650, 'JP', '日本', 'Japan'],
  ['sydney', '悉尼', 'Sydney', -33.869, 151.209, 'AU', '澳大利亚', 'Australia']
].map(([id, name, englishName, lat, lon, countryId, country, englishCountry]) => ({
  ...place(id, name, englishName, lat, lon), countryId, country,
  en: { name: englishName, country: englishCountry }
}));

export const geography = { provinces, cities, countries, overseasCities };

const district = (label, englishName, englishLabel, lat, lon) => ({
  label, en: { name: englishName, label: englishLabel }, lat, lon
});

export const districts = {
  乐从: district('顺德 · 乐从', 'Lecong', 'Shunde · Lecong', 22.957, 113.099),
  龙江: district('顺德 · 龙江', 'Longjiang', 'Shunde · Longjiang', 22.866, 113.087),
  北滘: district('顺德 · 北滘', 'Beijiao', 'Shunde · Beijiao', 22.935, 113.211),
  大良: district('顺德 · 大良', 'Daliang', 'Shunde · Daliang', 22.835, 113.259),
  伦教: district('顺德 · 伦教', 'Lunjiao', 'Shunde · Lunjiao', 22.873, 113.210),
  陈村: district('顺德 · 陈村', 'Chencun', 'Shunde · Chencun', 22.993, 113.238),
  南庄: district('禅城 · 南庄', 'Nanzhuang', 'Chancheng · Nanzhuang', 22.990, 113.000)
};

export const industries = [
  { id: 'furniture', name: '家具制造', en: { name: 'Furniture' } },
  { id: 'electronics', name: '电子硬件', en: { name: 'Electronic hardware' } }
];

export const categoriesByIndustry = {
  furniture: ['商用家具', '软体家具', '实木家具'],
  electronics: ['电子制造', '智能硬件', '零部件']
};

export const categories = Object.values(categoriesByIndustry).flat();
const englishCategories = {
  商用家具: 'Commercial furniture', 软体家具: 'Upholstered furniture', 实木家具: 'Solid wood furniture',
  电子制造: 'Electronics manufacturing', 智能硬件: 'Smart hardware', 零部件: 'Components'
};
export const opportunityTypes = ['采购', '招聘', '项目合作'];

export const outsourcingFocuses = [
  { id: 'upgrade', name: '企业升级', en: { name: 'Business upgrade' } },
  { id: 'export', name: '企业出海', en: { name: 'Going global' } }
];

export function factoryLocation(cityId, districtName, category) {
  const area = cities.find(city => city.id === cityId) || overseasCities.find(city => city.id === cityId);
  const neighborhood = cityId === 'foshan' ? districts[districtName] : null;
  const label = area.countryId ? [...new Set([area.country, area.name])].join(' · ') : neighborhood?.label || area.name;
  const englishLabel = area.countryId ? [...new Set([area.en.name, area.en.country])].join(', ') : neighborhood?.en.label || area.en.name;
  return {
    industry: categoriesByIndustry.electronics.includes(category) ? 'electronics' : 'furniture',
    cityId: area.id, ...(area.countryId ? { countryId: area.countryId, simulated: true } : { provinceId: area.provinceId }), label,
    lat: neighborhood?.lat ?? area.lat,
    lon: neighborhood?.lon ?? area.lon,
    en: {
      label: englishLabel,
      district: neighborhood?.en.name || area.en.name,
      category: englishCategories[category]
    }
  };
}

function makeFactory(id, district, category, image, nameFields, englishFields, details = {}) {
  const {
    cityId = 'foshan', leadTime = '25–35 天', moq = 30, custom = true, visits = true,
    shops = [], offset = [0, 0], address, englishAddress
  } = details;
  const location = factoryLocation(cityId, district, category);
  const [name, product, summary] = nameFields;
  const [englishName, englishProduct, englishSummary] = englishFields;
  return {
    id, name, district, category, product, summary, ...location,
    address: address || location.label + ' · 示例产业园',
    lat: location.lat + offset[0], lon: location.lon + offset[1],
    image: '/images/' + image + '.jpg', custom, visits, moq, leadTime,
    contact: id + '@factory.example', shops,
    en: {
      ...location.en, name: englishName, product: englishProduct, summary: englishSummary,
      address: englishAddress || location.en.label + ' · Demo industrial park',
      leadTime: leadTime.replace(' 天', ' days')
    }
  };
}

export const cookingDemoFactory = makeFactory('lingnan-cook', '北滘', '智能硬件', 'detail',
  ['岭南智厨', '智能料理机', '带加热和搅拌功能的台式智能料理机。'],
  ['Lingnan Smart Kitchen', 'Smart cooking machine', 'A countertop cooking machine with heating and stirring.'],
  { visits: false, moq: 100 });

export const cookingDemoBrief = {
  id: 'cooking-localization', ownerType: '厂家', owner: cookingDemoFactory.name, factoryId: cookingDemoFactory.id,
  district: cookingDemoFactory.district, focus: 'export', type: '项目合作',
  title: '广东智能料理机｜西班牙、意大利本地化试点',
  detail: '岭南智厨准备在西班牙和意大利试销。寻找熟悉当地家庭厨房的菜谱顾问，使用样机验证菜谱、操作和屏幕提示。马德里顾问负责土豆蛋饼，米兰顾问负责蘑菇烩饭。',
  deliverable: '每个市场交付一套样机菜谱流程、本地语言屏幕提示和可复现的试做记录。',
  en: {
    title: 'Guangdong smart cooker · Spain and Italy pilot',
    detail: 'Lingnan Smart Kitchen is looking for local recipe consultants in Spain and Italy to test recipes, controls, and on-screen instructions. The Madrid consultant covers tortilla de patatas and the Milan consultant covers mushroom risotto.',
    deliverable: 'One tested recipe, localized screen prompts, and a repeatable test record for each market.'
  }
};

export const rehearsalFactories = [
  makeFactory('beijiao-chair', '北滘', '商用家具', 'chair',
    ['北滘雅座', '酒店真皮餐椅', '可看棕色皮料、耐磨测试样和酒店餐椅打样。'],
    ['Beijiao Hotel Seating', 'Leather hotel dining chairs', 'Review brown leather swatches, abrasion samples and hotel chair prototypes.'],
    { moq: 60, offset: [0.006, 0.006] }),
  makeFactory('lunjiao-chair', '伦教', '商用家具', 'studio',
    ['伦教合席', '真皮软包餐椅', '支持小批订单和座高调整，可预约检查样椅。'],
    ['Lunjiao Contract Seating', 'Leather upholstered dining chairs', 'Small production runs and adjustable seat height, with showroom sample checks.'],
    { moq: 45, offset: [0.003, 0.006] }),
  makeFactory('longjiang-chair', '龙江', '软体家具', 'showroom',
    ['龙江和悦椅业', '真皮餐厅座椅', '展厅支持两款皮料对比和坐感试样。'],
    ['Longjiang Dining Seating', 'Leather restaurant chairs', 'The showroom offers side-by-side leather finishes and seat comfort samples.'],
    { moq: 80, offset: [-0.006, 0.006] }),
  makeFactory('daliang-chair', '大良', '商用家具', 'chair',
    ['大良栩木座具', '实木框架真皮餐椅', '可查看木架、了解出口包装和确认皮革颜色。'],
    ['Daliang Xumu Seating', 'Wood-frame leather dining chairs', 'Inspect timber frames, export packaging and available leather colors.'],
    { moq: 70, offset: [-0.005, 0.01] })
];

export const factories = [
  makeFactory('zhiwu', '乐从', '商用家具', 'studio',
    ['织物家具制造', '弧背皮质餐椅', '为酒店和餐饮空间提供小批量定制家具，可按色卡换面料，并在展厅确认样品。'],
    ['Zhiwu Furniture', 'Curved-back leather dining chair', 'Small-batch furniture for hotels and restaurants. Choose upholstery from a swatch card and approve samples at the showroom.'],
    { moq: 50, leadTime: '30–40 天', shops: [{ name: '淘宝', url: null }, { name: '亚马逊', url: null }] }),
  makeFactory('juyi', '龙江', '软体家具', 'showroom',
    ['居义软体工坊', '模块化皮质休闲沙发', '专做酒店大堂和公寓沙发，可定制模块尺寸，展厅提供皮革、面料与海绵样品。'],
    ['Juyi Upholstery Studio', 'Modular leather lounge sofa', 'Lobby and apartment sofas with custom module sizes and showroom samples for leather, fabric, and foam.'],
    { moq: 20, shops: [{ name: '抖音', url: null }] }),
  makeFactory('hefang', '北滘', '实木家具', 'atelier',
    ['合方实木家具', '白蜡木高脚凳', '以白蜡木和橡木为主，提供小批打样、木色选配和出口包装。'],
    ['Hefang Woodworks', 'Ash wood bar stool', 'Ash and oak furniture with sample runs, finish options, and export packaging.'],
    { moq: 40 }),
  makeFactory('mumu', '大良', '商用家具', 'detail',
    ['木末空间工厂', '展厅灯具与陈列配套', '面向家居展厅提供灯具、陈列台与配套柜体，支持来图打样。'],
    ['Mumu Spatial Works', 'Showroom lighting and displays', 'Display tables, lighting, and cabinetry for showrooms. Samples can be made from supplied drawings.'],
    { moq: 25, visits: false }),
  makeFactory('wanju', '伦教', '商用家具', 'living',
    ['万聚酒店家具', '酒店客房套系', '为精品酒店提供皮质床头软包、客房家具配套，可安排看样和工程交付咨询。'],
    ['Wanju Hospitality Furniture', 'Guest-room furniture collection', 'Boutique hotel room packages with leather headboards, showroom appointments, and project delivery guidance.'],
    { moq: 50 }),
  makeFactory('liangmu', '陈村', '软体家具', 'chair',
    ['良木椅业', '软包休闲椅', '面向餐饮和公区空间供应软包座椅，提供皮革和织物选样。'],
    ['Liangmu Seating', 'Upholstered lounge chair', 'Restaurant and public-area seating with leather and textile swatches.'],
    { moq: 35, custom: false }),
  makeFactory('fangjian', '南庄', '商用家具', 'showroom',
    ['方间商用空间', '会客区休闲套装', '可为企业展厅、商场休息区提供组合家具及现场测量。'],
    ['Fangjian Commercial Interiors', 'Reception seating collection', 'Furniture sets and site measurement for commercial showrooms and retail lounges.'],
    { moq: 20, visits: false }),
  makeFactory('manyu', '乐从', '软体家具', 'living',
    ['漫屿沙发制造', '转角真皮沙发', '提供意式转角沙发、皮料色卡及坐感样品。'],
    ['Manyu Sofa Works', 'Leather corner sofa', 'Italian-style corner sofas with leather swatches and seating samples.'],
    { offset: [-0.012, -0.012], moq: 20 }),
  makeFactory('qimu', '龙江', '软体家具', 'showroom',
    ['栖木软包家具', '真皮双人沙发', '可预约看款、选皮和对比缝线工艺，支持小批量打样。'],
    ['Qimu Upholstery', 'Two-seat leather sofa', 'Showroom appointments for leather selection, stitching comparisons, and small sample runs.'],
    { offset: [0.014, 0.016], moq: 15 }),
  makeFactory('puyan', '大良', '商用家具', 'chair',
    ['朴研座具制造', '皮质餐椅与卡座', '为餐厅和酒店生产成套座具，可查看皮革样板和框架结构。'],
    ['Puyan Seating Works', 'Leather dining chairs and booths', 'Contract seating for restaurants and hotels with leather swatches and frame samples.'],
    { offset: [0.008, -0.011], moq: 200 }),
  makeFactory('hexing', '东莞', '实木家具', 'atelier',
    ['合兴木作', '橡木吧凳', '为餐饮品牌提供实木座椅和木色打样。'],
    ['Hexing Woodcraft', 'Oak bar stool', 'Solid wood seating and finish samples for food-service brands.'],
    { cityId: 'dongguan', offset: [-0.04, -0.02] }),
  makeFactory('jingzhu', '东莞', '软体家具', 'showroom',
    ['静筑沙发制造', '布艺沙发', '支持商用沙发和座椅的小批量订制。'],
    ['Jingzhu Sofa Works', 'Fabric sofa', 'Small-batch custom commercial sofas and seating.'],
    { cityId: 'dongguan', offset: [0.02, 0.03] }),
  makeFactory('chengju', '广州', '商用家具', 'living',
    ['层居家居', '酒店家具套系', '为酒店提供样板间方案和成套家具。'],
    ['Chengju Interiors', 'Hotel room collection', 'Model rooms and complete furniture packages for hotels.'],
    { cityId: 'guangzhou' }),
  makeFactory('linjian', '杭州', '实木家具', 'atelier',
    ['林间木作', '白蜡木家具', '提供木色和表面处理的小批选样。'],
    ['Linjian Woodworks', 'Ash wood furniture', 'Small-run samples in several wood finishes.'],
    { cityId: 'hangzhou' }),
  makeFactory('shuhua', '苏州', '软体家具', 'showroom',
    ['舒华软装', '商用布艺座椅', '为餐厅和办公场所生产布艺座椅。'],
    ['Shuhua Upholstery', 'Commercial fabric seating', 'Fabric seating for restaurants and workplaces.'],
    { cityId: 'suzhou' }),
  makeFactory('haisen', '厦门', '商用家具', 'living',
    ['海森酒店家具', '酒店成套家具', '提供从设计图到样品的酒店家具配套服务。'],
    ['Haisen Hotel Furniture', 'Hotel furniture package', 'Hotel furniture coordination from technical drawings to samples.'],
    { cityId: 'xiamen', offset: [0.02, -0.02] }),
  makeFactory('yueyuan', '厦门', '实木家具', 'atelier',
    ['月原木制品', '实木凳与边几', '生产民宿和零售空间用的实木小件。'],
    ['Yueyuan Timber Goods', 'Solid wood stools and side tables', 'Small wood furniture for guesthouses and retail spaces.'],
    { cityId: 'xiamen', offset: [-0.01, 0.04] }),
  makeFactory('sanchuan', '成都', '软体家具', 'chair',
    ['三川软体制造', '休闲椅', '为西南地区的酒店和零售空间供应座椅。'],
    ['Sanchuan Seating', 'Lounge chairs', 'Seating for hotels and retailers in southwest China.'],
    { cityId: 'chengdu' }),
  makeFactory('lanwan', '青岛', '商用家具', 'showroom',
    ['蓝湾家具工房', '会客区座椅', '提供办公休闲空间的成套座椅。'],
    ['Lanwan Furniture Works', 'Reception seating', 'Coordinated seating for workplaces and reception spaces.'],
    { cityId: 'qingdao' }),
  makeFactory('yuntu', '深圳', '电子制造', 'hardware',
    ['云图电子制造', '小批量 PCB 贴片', '支持研发样机、试产和多品种小批量贴片。'],
    ['Yuntu Electronics', 'Low-volume PCB assembly', 'PCB assembly for prototypes, pilot runs, and high-mix orders.'],
    { cityId: 'shenzhen', offset: [0.025, -0.07], moq: 25 }),
  makeFactory('xingqiao', '深圳', '智能硬件', 'circuits',
    ['星桥智能硬件', '工业物联网网关', '提供工业网关、电路板打样和外壳联合验证。'],
    ['Xingqiao Smart Hardware', 'Industrial IoT gateway', 'Industrial gateways, prototype boards, and joint enclosure validation.'],
    { cityId: 'shenzhen', offset: [-0.033, -0.038], moq: 20 }),
  makeFactory('weixun', '深圳', '零部件', 'circuits',
    ['微讯精密部件', '连接器和小型线束', '为消费电子及物联网设备提供定制连接组件。'],
    ['Weixun Components', 'Connectors and compact harnesses', 'Custom interconnects for consumer electronics and IoT devices.'],
    { cityId: 'shenzhen', offset: [0.04, 0.05], moq: 80 }),
  makeFactory('qiyuan', '深圳', '电子制造', 'hardware',
    ['启元电子工房', '嵌入式控制板', '提供功能测试夹具与工程确认样品。'],
    ['Qiyuan Electronics Lab', 'Embedded control board', 'Functional test fixtures and engineering qualification samples.'],
    { cityId: 'shenzhen', offset: [-0.005, 0.08], moq: 20 }),
  makeFactory('jinqiao', '东莞', '零部件', 'hardware',
    ['金桥五金电子', '铝合金电子外壳', '小批量 CNC 加工，可提供表面处理样品。'],
    ['Jinqiao Precision', 'Aluminum electronics enclosure', 'Small-batch CNC work with surface-finish prototypes.'],
    { cityId: 'dongguan', offset: [0.018, -0.023], moq: 30 }),
  makeFactory('changxin', '东莞', '电子制造', 'circuits',
    ['长信电路制造', '多层电路板', '提供工程打样、装配与来料检测。'],
    ['Changxin Circuit Works', 'Multilayer circuit board', 'Engineering samples, assembly, and incoming inspection.'],
    { cityId: 'dongguan', offset: [-0.028, 0.035], moq: 40 }),
  makeFactory('guangling', '广州', '智能硬件', 'circuits',
    ['广灵传感设备', '仓储环境传感器', '面向仓配场景提供温湿度传感器和控制模组。'],
    ['Guangling Sensors', 'Warehouse environment sensor', 'Temperature, humidity, and control modules for logistics.'],
    { cityId: 'guangzhou', moq: 50 }),
  makeFactory('qiyun', '苏州', '电子制造', 'hardware',
    ['栖云工控电子', '设备数据采集板', '为工业自动化设备提供整板组装与检测。'],
    ['Qiyun Industrial Electronics', 'Data-acquisition board', 'Board assembly and testing for industrial automation.'],
    { cityId: 'suzhou' }),
  makeFactory('ningqi', '南京', '智能硬件', 'circuits',
    ['宁启终端工坊', '桌面测试终端', '支持订制桌面监控及测试终端样机。'],
    ['Ningqi Device Studio', 'Desktop test terminal', 'Custom prototypes for monitoring and desktop test stations.'],
    { cityId: 'nanjing', moq: 10 }),
  makeFactory('yunzhou', '杭州', '智能硬件', 'hardware',
    ['云舟嵌入式', '低功耗开发套件', '提供嵌入式传感开发板及试产支持。'],
    ['Yunzhou Embedded', 'Low-power development kit', 'Embedded sensor boards and pilot production support.'],
    { cityId: 'hangzhou', moq: 20 }),
  makeFactory('yongji', '宁波', '零部件', 'circuits',
    ['甬集机电部件', '车间连接组件', '可按图打样设备线束和连接组件。'],
    ['Yongji Components', 'Workshop interconnect assembly', 'Cable harness and interconnect samples from drawings.'],
    { cityId: 'ningbo' }),
  makeFactory('luming', '厦门', '电子制造', 'hardware',
    ['鹭明设备电子', '便携仪表控制板', '提供便携设备控制板装配与小批验证。'],
    ['Luming Device Electronics', 'Portable instrument control board', 'Assembly and low-volume validation for portable equipment.'],
    { cityId: 'xiamen' }),
  makeFactory('rongyuan', '成都', '智能硬件', 'circuits',
    ['蓉原智能设备', '工业采集终端', '供应传感原型及现场联调支持。'],
    ['Rongyuan Smart Devices', 'Industrial acquisition terminal', 'Sensor prototypes and on-site integration support.'],
    { cityId: 'chengdu', moq: 15 }),
  makeFactory('hudson-contract', '纽约', '商用家具', 'showroom',
    ['哈德逊商用家具', '精品酒店软包餐椅', '可协作开发酒店样板间家具，提供皮料选样、木架试装和北美配送规格。'],
    ['Hudson Contract Furnishings', 'Upholstered dining chairs for boutique hotels', 'Develops model-room furniture with leather swatches, frame trials, and North American delivery specifications.'],
    { cityId: 'new-york', moq: 24, visits: false }),
  makeFactory('pacific-boardworks', '洛杉矶', '电子制造', 'circuits',
    ['太平洋电路工坊', '小批量 PCB 组装', '为物联网设备提供样板焊接、功能测试和北美小批量补产。'],
    ['Pacific Boardworks', 'Low-volume PCB assembly', 'Provides prototype soldering, functional testing, and short-run assembly for IoT teams in North America.'],
    { cityId: 'los-angeles', moq: 10, visits: false }),
  makeFactory('maple-joinery', '多伦多', '实木家具', 'atelier',
    ['枫岸木作', '白橡木餐桌与边柜', '为家居品牌提供白橡木样品、表面处理和可拆装结构试产。'],
    ['Maple Shore Joinery', 'White oak dining tables and sideboards', 'Offers white oak samples, finish trials, and knock-down prototypes for homeware brands.'],
    { cityId: 'toronto', moq: 16, visits: false }),
  makeFactory('valle-enclosures', '墨西哥城', '零部件', 'hardware',
    ['山谷精密部件', '铝合金设备外壳', '覆盖 CNC 手板、表面处理与片区小批量装配，可配合西英双语规格评审。'],
    ['Valle Precision Enclosures', 'Aluminum device enclosures', 'Offers CNC prototypes, finishing, and local pilot assembly with bilingual Spanish–English spec reviews.'],
    { cityId: 'mexico-city', moq: 20, visits: false }),
  makeFactory('spree-control', '柏林', '智能硬件', 'hardware',
    ['施普雷控制设备', '工业传感器网关', '为设备集成商制造小批网关，提供功能验收记录和样机配置文件。'],
    ['Spree Control Works', 'Industrial sensor gateways', 'Builds short-run gateways for integrators and supplies acceptance records and prototype configuration files.'],
    { cityId: 'berlin', moq: 15, visits: false }),
  makeFactory('spree-contract', '柏林', '商用家具', 'chair',
    ['施普雷商用座具', '公共空间模块座椅', '面向办公和公共空间，提供座椅模块打样与可替换面料测试。'],
    ['Spree Contract Seating', 'Modular seating for shared spaces', 'Prototypes modular seating and tests replaceable upholstery for offices and public spaces.'],
    { cityId: 'berlin', moq: 18, visits: false, offset: [.014, .012] }),
  makeFactory('creek-hospitality', '迪拜', '软体家具', 'living',
    ['湾岸酒店家具', '酒店大堂沙发和卡座', '可为酒店工程提供本地样板、皮革与织物色卡，以及现场安装协调。'],
    ['Creek Hospitality Works', 'Hotel lobby sofas and banquettes', 'Provides local mock-ups, leather and textile swatches, and installation coordination for hotel projects.'],
    { cityId: 'dubai', moq: 12, visits: false }),
  makeFactory('strait-sensor', '新加坡', '智能硬件', 'hardware',
    ['海峡传感制造', '仓储温湿度传感器', '支持东南亚试销批次、固件配置与产品序列号追踪。'],
    ['Strait Sensor Works', 'Warehouse temperature and humidity sensors', 'Supports Southeast Asian pilot orders, firmware configuration, and serial-number traceability.'],
    { cityId: 'singapore', moq: 20, visits: false }),
  makeFactory('saigon-upholstery', '胡志明市', '软体家具', 'showroom',
    ['西贡软体工坊', '模块化软包沙发', '可配合东南亚渠道做小批量打样，提供面料清单和包装尺寸数据。'],
    ['Saigon Upholstery Works', 'Modular upholstered sofas', 'Produces pilot samples for Southeast Asian distributors and supplies textile lists and packing dimensions.'],
    { cityId: 'ho-chi-minh-city', moq: 24, visits: false }),
  makeFactory('kensho-assembly', '东京', '电子制造', 'circuits',
    ['研匠电子装配', '控制板与测试夹具', '可做工程试产、功能测试和日语验收记录，适合进入日本市场前的样机验证。'],
    ['Kensho Electronics Assembly', 'Controller boards and test fixtures', 'Offers pilot assembly, functional testing, and Japanese acceptance records for pre-launch validation.'],
    { cityId: 'tokyo', moq: 10, visits: false })
];

const domesticOpportunities = [
  {
    id: 'quality-ai', type: '项目合作', ownerType: '厂家', owner: '织物家具制造', factoryId: 'zhiwu',
    district: '乐从', title: '软包餐椅 AI 质检｜学生兼职项目',
    deliverable: '可演示的瑕疵识别原型和一份验证记录',
    detail: '想找会做图像分类或目标检测的同学，用一批样品照片验证面料瑕疵识别。可远程，展厅可预约。',
    en: {
      owner: 'Zhiwu Furniture', type: 'Project', title: 'AI quality inspection for upholstered chairs · Student project',
      deliverable: 'A demonstrable defect detection prototype and one validation report',
      detail: 'Help test fabric defect detection on a set of sample photos. Remote work and showroom visits are available.'
    }
  },
  {
    id: 'hotel-chairs', type: '采购', ownerType: '个人', owner: 'Alex · 酒店采购（模拟）',
    district: '乐从', title: '采购 50 把可定制皮质餐椅',
    detail: '希望先到厂看样，确认商用耐磨皮料，交期约 40 天。可用英文沟通。',
    en: {
      owner: 'Alex · Hotel buyer (demo)', type: 'Sourcing', title: 'Source 50 custom leather dining chairs',
      detail: 'Visit a showroom, check contract-grade leather, and aim for a 40-day delivery window. English inquiries are welcome.'
    },
    profile: {
      role: '酒店采购', bio: '负责一家精品酒店的餐区翻新，希望直接与能小批量定制的厂家合作。',
      en: {
        role: 'Hotel buyer',
        bio: 'I am renovating the dining area at a boutique hotel and want to work directly with a factory that takes small custom orders.'
      }
    }
  },
  {
    id: 'sample-maker', type: '招聘', ownerType: '厂家', owner: '合方实木家具', factoryId: 'hefang',
    district: '北滘', title: '招实木打样助理',
    detail: '支持实习，参与餐椅尺寸复核、试装和打样登记，有基础 CAD 经验优先。',
    en: {
      owner: 'Hefang Woodworks', type: 'Hiring', title: 'Solid wood prototyping assistant',
      detail: 'Interns can help verify seating dimensions, fit prototypes, and log samples. Basic CAD skills are welcome.'
    }
  },
  {
    id: 'fabric-supply', type: '采购', ownerType: '厂家', owner: '居义软体工坊', factoryId: 'juyi',
    district: '龙江', title: '寻找商用耐磨面料供应商',
    detail: '常规浅灰和驼色，先需要 3 份打样色卡，稳定后按月采购。',
    en: {
      owner: 'Juyi Upholstery Studio', type: 'Sourcing', title: 'Commercial upholstery fabric supplier wanted',
      detail: 'We need three swatch cards in light grey and camel to start, followed by monthly orders once approved.'
    }
  },
  {
    id: 'pcb-onboarding', type: '项目合作', ownerType: '厂家', owner: '云图电子制造', factoryId: 'yuntu',
    district: '深圳', title: '把小批量 PCB 样机验收流程做成工具',
    deliverable: '验收清单、照片记录和报告导出原型',
    detail: '寻找前端开发者或产品设计师，制作样机验收清单、照片记录和报告导出原型。首期周期 2 周，可线下访谈。',
    en: {
      owner: 'Yuntu Electronics', type: 'Project', title: 'Build a PCB prototype acceptance tool',
      deliverable: 'A prototype with a checklist, photo log, and report export',
      detail: 'We need a frontend developer or product designer to prototype a checklist, photo log, and report export. The first phase is two weeks and includes optional on-site interviews.'
    }
  },
  {
    id: 'enclosure-redesign', type: '项目合作', ownerType: '厂家', owner: '金桥五金电子', factoryId: 'jinqiao',
    district: '东莞', title: '合作改进工业设备外壳',
    deliverable: '外壳 3D 模型与一轮打样评审',
    detail: '寻找工业设计师协作改进手持设备外壳，重点是散热、握持和小批量装配。交付 3D 模型和一轮打样评审。',
    en: {
      owner: 'Jinqiao Precision', type: 'Project', title: 'Redesign an industrial device enclosure',
      deliverable: 'An enclosure 3D model and one prototype review',
      detail: 'Work with us on a handheld enclosure for better heat dissipation, grip, and small-batch assembly. Deliver a 3D model and one prototype review.'
    }
  },
  {
    id: 'hotel-catalog', type: '项目合作', ownerType: '厂家', owner: '万聚酒店家具', factoryId: 'wanju',
    district: '伦教', title: '制作双语酒店家具选品册',
    focus: 'export', deliverable: '双语产品选品册和可交接的产品图片',
    detail: '寻找擅长摄影、编辑和商务英语的伙伴，把样品图、工艺和交付信息整理成面向海外采购的双语选品册。',
    en: {
      owner: 'Wanju Hospitality Furniture', type: 'Project', title: 'Create a bilingual hospitality furniture catalog',
      deliverable: 'A bilingual product catalog and organized product images',
      detail: 'We seek a collaborator in photography, editing, or business English to organize sample photos, specifications, and fulfillment details for overseas buyers.'
    }
  },
  {
    id: 'overseas-inquiry-handoff', type: '项目合作', ownerType: '厂家', owner: '星桥智能硬件', factoryId: 'xingqiao',
    district: '深圳', title: '整理海外买家的询盘交接流程',
    focus: 'export', deliverable: '中英询盘登记表、常见问题回复模板和一份交接说明',
    detail: '希望找熟悉商务英语的协作者，为工业网关询盘梳理规格确认、打样和报价三个环节。',
    en: {
      owner: 'Xingqiao Smart Hardware', type: 'Project', title: 'Set up an overseas buyer inquiry handoff',
      deliverable: 'A bilingual inquiry tracker, FAQ reply templates, and a handoff guide',
      detail: 'We want a business English collaborator to document specification checks, sampling, and quotations for industrial gateway inquiries.'
    }
  },
  {
    id: 'overseas-leather-samples', type: '项目合作', ownerType: '厂家', owner: '织物家具制造', factoryId: 'zhiwu',
    district: '乐从', title: '制作海外客户用的面料样品说明',
    focus: 'export', deliverable: '一份英文面料样品页和一张可编辑的样品清单',
    detail: '需要协作者整理皮革和织物样品照片，给海外酒店采购说明颜色、保养和寄样流程。',
    en: {
      owner: 'Zhiwu Furniture', type: 'Project', title: 'Prepare upholstery samples for overseas buyers',
      deliverable: 'An English upholstery sample sheet and an editable sample inventory',
      detail: 'Organize leather and fabric sample photos and explain color options, care, and sample delivery to overseas hotel buyers.'
    }
  }
];

const overseasProfiles = [
  ['maya-brooks', 'Maya Brooks', 'new-york', '英语', 'English',
    '酒店家具采购顾问', 'Hospitality furniture sourcing consultant',
    '可协助家具品牌整理酒店采购清单、样品寄送与经销商洽谈资料。',
    'Helps furniture brands prepare hotel buyer briefs, sample shipments, and distributor meetings.'],
  ['lucas-reed', 'Lucas Reed', 'new-york', '英语、西班牙语', 'English, Spanish',
    '北美渠道拓展', 'North American distribution',
    '可筛选家居零售商并安排访谈，整理零售渠道、报价和试单反馈。',
    'Screens home retail accounts, arranges interviews, and summarizes distribution, pricing, and pilot-order feedback.'],
  ['camila-ortiz', 'Camila Ortiz', 'los-angeles', '英语、西班牙语', 'English, Spanish',
    '跨境电商与独立站运营', 'Cross-border ecommerce and DTC operations',
    '可制作 Shopify 英文商品页，设置美国市场物流说明、退货流程与转化追踪。',
    'Builds English Shopify product pages and documents US shipping, returns, and conversion tracking.'],
  ['elena-morris', 'Elena Morris', 'los-angeles', '英语', 'English',
    '产品摄影与短视频', 'Product photographer and video producer',
    '可为家居、消费电子拍摄产品目录、尺寸演示和短视频，适配北美电商页面。',
    'Shoots product catalogs, sizing demos, and short videos for US home goods and consumer electronics listings.'],
  ['claire-gagnon', 'Claire Gagnon', 'toronto', '英语、法语', 'English, French',
    '加拿大英法本地化', 'English and French localization for Canada',
    '可审校家具及消费品包装、商品页和客服话术，整理英法术语表。',
    'Reviews packaging, product pages, and support copy for furniture and consumer goods and builds bilingual glossaries.'],
  ['diego-salazar', 'Diego Salazar', 'mexico-city', '西班牙语、英语', 'Spanish, English',
    '拉美分销渠道调研', 'Latin American distribution research',
    '可走访墨西哥经销商，梳理家居和智能硬件新品的试单流程与本地售后预期。',
    'Interviews Mexican distributors and maps trial orders and local after-sales needs for home goods and smart hardware.'],
  ['amara-clarke', 'Amara Clarke', 'london', '英语', 'English',
    '英国市场研究与零售调研', 'UK market and retail research',
    '可访谈英国买家，核对家具定价、陈列渠道及新品上市节奏。',
    'Interviews UK buyers and benchmarks furniture pricing, retail channels, and launch calendars.'],
  ['elliot-shaw', 'Elliot Shaw', 'london', '英语', 'English',
    '跨境物流与仓配协调', 'Cross-border logistics and fulfilment',
    '可比较英国海外仓报价，整理大件家具送装、退货和样品寄送流程。',
    'Compares UK fulfilment quotes and maps delivery, assembly, returns, and sample shipping for bulky furniture.'],
  ['lea-hoffmann', 'Lea Hoffmann', 'berlin', '德语、英语', 'German, English',
    '欧盟产品合规协调', 'EU product compliance coordination',
    '可梳理智能硬件的 CE 文件清单、实验室沟通和德国包装登记资料。',
    'Coordinates CE documentation, lab communication, and German packaging registration records for smart hardware.'],
  ['jonas-weber', 'Jonas Weber', 'berlin', '德语、英语', 'German, English',
    '德语产品本地化', 'German product localization',
    '可本地化智能硬件说明书、商品页和售后 FAQ，统一从包装到客服的德语术语。',
    'Localizes smart hardware manuals, product pages, and support FAQs with consistent German terminology.'],
  ['ines-moreau', 'Inès Moreau', 'paris', '法语、英语', 'French, English',
    '法语品牌内容与本地化', 'French brand content and localization',
    '可为设计家居改写法语产品目录、官网页面和渠道介绍，适配法国零售客户。',
    'Adapts design furniture catalogs, site copy, and channel presentations for French retail customers.'],
  ['theo-laurent', 'Théo Laurent', 'paris', '法语、英语', 'French, English',
    '欧洲家居零售采购', 'European home retail buying',
    '可协助家居品牌准备法国家居买家洽谈、样品表和新品定价对比。',
    'Helps homeware brands prepare French buyer meetings, sample sheets, and pricing comparisons.'],
  ['nadia-haddad', 'Nadia Haddad', 'dubai', '阿拉伯语、英语', 'Arabic, English',
    '海湾酒店渠道顾问', 'Gulf hospitality channel consultant',
    '可协助准备酒店工程供应商名单、家具样品简报和阿英双语见面材料。',
    'Builds hospitality supplier lists and prepares furniture sample briefs and Arabic–English meeting materials.'],
  ['omar-khalil', 'Omar Khalil', 'dubai', '阿拉伯语、英语', 'Arabic, English',
    '中东展会与本地商务', 'Middle East events and local business development',
    '可协调迪拜展会会议、样品入场和阿语经销商跟进，整理会后意向。',
    'Coordinates Dubai trade show meetings, sample logistics, and Arabic distributor follow-up.'],
  ['rachel-tan', 'Rachel Tan', 'singapore', '英语、普通话', 'English, Mandarin',
    '东南亚渠道与本地营销', 'Southeast Asia channels and local marketing',
    '可为家居品牌核对新加坡及东南亚经销渠道，制定产品上市和渠道试投放计划。',
    'Validates Singapore and Southeast Asia distributors and plans launch experiments for homeware brands.'],
  ['arjun-nair', 'Arjun Nair', 'singapore', '英语、泰米尔语', 'English, Tamil',
    '区域跨境物流与售后', 'Regional cross-border logistics and support',
    '可整理东南亚备件仓、海外仓和退换货服务商对比，适合智能硬件试销。',
    'Compares spare-parts fulfilment, regional warehouses, and returns providers for smart hardware pilots.'],
  ['linh-nguyen', 'Linh Nguyễn', 'ho-chi-minh-city', '越南语、英语', 'Vietnamese, English',
    '越南电商本地化运营', 'Vietnamese ecommerce localization',
    '可审校越南语商品页和电商客服脚本，跟踪家居产品的活动反馈。',
    'Reviews Vietnamese listings and ecommerce support scripts and tracks home goods campaign feedback.'],
  ['haruka-sato', 'Haruka Satō', 'tokyo', '日语、英语', 'Japanese, English',
    '日本商品本地化', 'Japanese product localization',
    '可审校日文家居商品页、安装说明和客服话术，整理使用场景反馈。',
    'Reviews Japanese home product pages, assembly instructions, and support copy and summarizes use-case feedback.'],
  ['ren-takahashi', 'Ren Takahashi', 'tokyo', '日语、英语', 'Japanese, English',
    '日本硬件渠道与售后', 'Japanese hardware distribution and after-sales',
    '可访谈日本零售渠道，整理消费硬件经销报价、入场要求和返修流程。',
    'Interviews Japanese retail channels and documents consumer hardware pricing, onboarding, and repair expectations.'],
  ['mila-bennett', 'Mila Bennett', 'sydney', '英语', 'English',
    '澳新家居零售渠道', 'Australia and New Zealand home retail channels',
    '可协助安排澳洲家具零售访谈，核对零售规格、质保和大件配送成本。',
    'Arranges Australian furniture retail interviews and reviews retail specifications, warranties, and bulky delivery costs.']
];

const overseasTalent = overseasCities.flatMap(city => {
  const address = [...new Set([city.country, city.name])].join(' · ');
  const englishAddress = [...new Set([city.en.name, city.en.country])].join(', ');
  return overseasProfiles.filter(profile => profile[2] === city.id)
    .map(([id, name, cityId, languages, englishLanguages, role, englishRole, bio, englishBio], index) => ({
      id, name, role, bio, languages, address, cityId, countryId: city.countryId,
      lat: city.lat + index * .012, lon: city.lon - index * .014, simulated: true,
      en: { name, role: englishRole, bio: englishBio, languages: englishLanguages, address: englishAddress }
    }));
});

export const people = [
  {
    id: 'rui-fang', name: '方睿', role: '计算机视觉 · 样图实验', district: '广州', provinceId: 'guangdong', cityId: 'guangzhou',
    lat: 23.1206, lon: 113.3252, address: '广州 · 海珠（模拟）',
    bio: '用电脑视觉做过表面瑕疵识别，愿意先看看样品照片、聊聊用轻量原型做验证的办法。',
    en: {
      name: 'Rui Fang', role: 'Computer vision · Sample-image experiments', district: 'Guangzhou', address: 'Haizhu, Guangzhou (demo)',
      bio: 'I have worked on visual surface defect detection and can discuss testing a small prototype with sample photos.'
    }
  },
  {
    id: 'qing-lin', name: '林晴', role: '产品设计师', district: '深圳', provinceId: 'guangdong', cityId: 'shenzhen',
    lat: 22.522, lon: 113.932, address: '深圳 · 南山（模拟）',
    bio: '擅长硬件项目的用户访谈和交互原型，可参与验收工具、开发板文档和产品入门体验设计。',
    en: {
      name: 'Qing Lin', role: 'Product designer', district: 'Shenzhen', address: 'Nanshan, Shenzhen (demo)',
      bio: 'I design research and interactive prototypes for hardware, from acceptance tools and board documentation to onboarding.'
    }
  },
  {
    id: 'chen-zhou', name: '周晨', role: '家具摄影与空间内容', district: '北滘', provinceId: 'guangdong', cityId: 'foshan',
    lat: 22.921, lon: 113.205, address: '佛山 · 北滘（模拟）',
    bio: '为展厅、酒店样板间和产品目录拍摄。希望与提供样品和工艺故事的厂家合作。',
    en: {
      name: 'Chen Zhou', role: 'Furniture and interior photographer', district: 'Beijiao', address: 'Beijiao, Foshan (demo)',
      bio: 'I photograph showrooms, hotel model rooms, and product catalogs. I am looking for factories with samples and stories about how they work.'
    }
  },
  {
    id: 'jia-he', name: '何佳', role: '工业设计与手板打样', district: '东莞', provinceId: 'guangdong', cityId: 'dongguan',
    lat: 22.970, lon: 113.801, address: '东莞 · 松山湖（模拟）',
    bio: '可以用 CAD 做外壳结构设计，能与工程师和供应商协调试产、小批量装配评审。',
    en: {
      name: 'Jia He', role: 'Industrial design and prototyping', district: 'Dongguan', address: 'Songshan Lake, Dongguan (demo)',
      bio: 'I model enclosures with CAD and work with engineers and suppliers on pilot runs and assembly reviews.'
    }
  },
  {
    id: 'yan-luo', name: '罗妍', role: '家具采购顾问', district: '乐从', provinceId: 'guangdong', cityId: 'foshan',
    lat: 22.958, lon: 113.106, address: '佛山 · 乐从（模拟）', languages: '普通话、英语、粤语',
    simulated: true, procurementIntermediary: true,
    bio: '协助海外酒店采购对接佛山家具厂，整理中英规格、安排看样并跟进报价。',
    en: { name: 'Yan Luo', role: 'Furniture sourcing consultant', languages: 'Mandarin, English, Cantonese',
      address: 'Lecong, Foshan (demo)', bio: 'Coordinates factory introductions, bilingual specifications, sample visits, and quotations for overseas hotels.' }
  },
  {
    id: 'ke-zheng', name: '郑科', role: '跨境采购与样品协调', district: '陈村', provinceId: 'guangdong', cityId: 'foshan',
    lat: 22.991, lon: 113.227, address: '佛山 · 陈村（模拟）', languages: '普通话、英语',
    simulated: true, procurementIntermediary: true,
    bio: '核对小批订单、打样费用和样品寄送单，可陪同家具看样并整理会议纪要。',
    en: { name: 'Ke Zheng', role: 'Cross-border sourcing and sampling', languages: 'Mandarin, English',
      address: 'Chencun, Foshan (demo)', bio: 'Checks small orders, sample costs, and courier documents and can coordinate showroom visits.' }
  },
  ...overseasTalent
];

const overseasBriefs = [
  ['us-hotel-sample-review', 'maya-brooks',
    ['为纽约精品酒店做餐椅样品评审', '想找熟悉商用家具的中国协作者，协调两家工厂的皮质餐椅样品，核对耐磨资料和寄样进度。', '双语样品对比表、皮料规格摘要和寄样清单'],
    ['Review dining chair samples for a New York hotel', 'Looking for a collaborator in China to coordinate leather dining chair samples from two factories, verify wear-test documents, and track shipments.', 'A bilingual sample comparison, an upholstery specification summary, and a shipping checklist']],
  ['de-ce-document-handoff', 'lea-hoffmann',
    ['整理出口德国的智能硬件技术资料', '希望与深圳硬件厂或技术写作者合作，汇总现有测试报告和标签资料，并列出需向实验室确认的问题。', '英文技术文件索引、标签核对表和待补资料清单'],
    ['Organize smart hardware documentation for Germany', 'Seeking a Shenzhen hardware manufacturer or technical writer to organize existing test reports and label files and list questions for the testing lab.', 'An English document index, a label checklist, and a list of missing documents']],
  ['ae-hospitality-arabic-kit', 'nadia-haddad',
    ['制作迪拜酒店工程采购用的阿英选品册', '想与佛山家具厂及设计师合作，为酒店工程团队整理软包成品、可选皮料、交期和样品寄送信息。', '阿英双语选品册、可编辑产品规格页和样品清单'],
    ['Create an Arabic–English furniture catalog for Dubai hotel buyers', 'Looking for Foshan suppliers and a designer to document upholstered products, leather options, lead times, and sample delivery for hotel procurement teams.', 'An Arabic–English catalog, editable product specification sheets, and a sample list']],
  ['sg-retail-pilot', 'rachel-tan',
    ['为新加坡家居经销商做首批试销资料', '计划对接中国家居品牌，整理小批试单产品、英文商品信息、备件和退换货流程。', '英文试销资料包、首批选品表和售后交接说明'],
    ['Prepare a retail pilot for a Singapore distributor', 'We want to work with Chinese homeware brands on a small trial order, English product information, spare parts, and returns.', 'An English pilot sales kit, an initial assortment, and an after-sales handoff']],
  ['jp-homeware-localization', 'haruka-sato',
    ['把中国产家居产品说明本地化到日本', '寻找熟悉家具装配的协作者，一起复核日语安装说明、尺寸标示和电商常见问题。', '日语安装说明、商品页和术语表'],
    ['Localize Chinese homewares for Japan', 'Looking for a collaborator familiar with furniture assembly to review Japanese instructions, product dimensions, and ecommerce FAQs.', 'Japanese assembly instructions, product page copy, and a glossary']],
  ['mx-distributor-research', 'diego-salazar',
    ['为中国智能硬件调研墨西哥分销渠道', '想找熟悉硬件产品的伙伴，整理零售渠道访谈提纲、试单门槛和保修资料。', '西英双语渠道访谈摘要、潜在经销商分类及试单建议'],
    ['Research Mexican distribution for Chinese smart hardware', 'Looking for a hardware collaborator to prepare retail interviews, check trial-order requirements, and review warranty materials.', 'Spanish–English interview notes, distributor categories, and pilot-order recommendations']]
].map(([id, publisherId, [title, detail, deliverable], [englishTitle, englishDetail, englishDeliverable]]) => {
  const publisher = overseasTalent.find(person => person.id === publisherId);
  const { name, cityId, countryId, address, lat, lon, role, bio, languages, en } = publisher;
  return {
    id, publisherId, owner: name, ownerType: '个人', type: '项目合作', focus: 'export',
    cityId, countryId, address, lat, lon, simulated: true, title, detail, deliverable,
    en: { owner: name, type: 'Project', title: englishTitle, detail: englishDetail, deliverable: englishDeliverable, address: en.address },
    profile: { role, bio, languages, en: { role: en.role, bio: en.bio, languages: en.languages } }
  };
});

export const opportunities = [...overseasBriefs, ...domesticOpportunities];

export const seedMembers = [{
  id: 'alex-us', name: 'Alex Morgan', role: '酒店采购', country: 'US', lat: 40.74, lon: -73.99, verified: true, simulated: true,
  en: { name: 'Alex Morgan', role: 'Hotel buyer' }, opportunityId: 'hotel-chairs'
}];

export const initialProfile = {
  name: '林可（模拟）', district: '乐从', role: '学生 · 计算机视觉',
  bio: '可以用 Python 做基础视觉检测，希望找一项可远程的 AI 质检项目。', portfolio: '',
  en: {
    name: 'Lin Ke (demo)', role: 'Student · Computer vision',
    bio: 'I build basic visual inspection tools in Python and would like to join a remote AI quality inspection project.'
  }
};
