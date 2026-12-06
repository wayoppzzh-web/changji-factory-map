const copy = {
  close: ['关闭', 'Close'],
  quote: ['引用', 'Quote'],
  you: ['你', 'You'],
  assistant: ['AI 客服 · 模拟', 'AI assistant · Demo'],
  chatEmpty: ['可以询问起订量、定制或到厂看样。', 'Ask about minimum orders, customization, or factory visits.'],
  minimumOrder: ['起订量', 'Minimum order'],
  units: ['{count} 件', '{count} units'],
  leadTime: ['交期', 'Lead time'],
  customization: ['定制', 'Customization'],
  negotiable: ['可沟通', 'Open to discussion'],
  standardDesigns: ['现有款式', 'Standard designs'],
  factoryVisit: ['到厂看样', 'Factory visits'],
  byAppointment: ['可预约', 'By appointment'],
  contactToConfirm: ['请联系确认', 'Contact to confirm'],
  contact: ['联系方式', 'Contact'],
  demo: ['示例', 'Demo'],
  save: ['收藏', 'Save'],
  saved: ['已收藏', 'Saved'],
  productPhoto: ['{product}示意图', 'Illustrative photo of {product}'],
  quotePhoto: ['引用图片提问', 'Ask about this photo'],
  quoteOverview: ['引用简介', 'Quote overview'],
  quoteBio: ['引用个人简介', 'Quote personal bio'],
  previewVideo: ['预览产品视频样片', 'Preview demo video'],
  bilingualChat: ['双语洽谈', 'Bilingual chat'],
  chatDemo: ['客服与翻译演示', 'Assistant and translation demo'],
  chatLoading: ['正在加载对话…', 'Loading conversation…'],
  message: ['消息', 'Message'],
  chatPlaceholder: ['询问产品、打样或采购', 'Ask about products, samples, or orders'],
  send: ['发送', 'Send'],
  sampleQuestion: ['填入示例问题', 'Use example question'],
  factoryProfile: ['厂家主页', 'Factory profile'],
  productVideo: ['产品视频', 'Product video'],
  videoTitle: ['家具宣传样片', 'Furniture promo sample'],
  videoNote: ['演示素材 · 预置生成结果', 'Demo footage · Pre-rendered sample'],
  remove: ['移除', 'Remove'],
  resumeOrPortfolio: ['简历或作品集', 'Résumé or portfolio'],
  resumeUpload: ['上传 PDF 简历', 'Upload PDF résumé'],
  resumeLimit: ['单个 PDF 最大 2 MB。演示请使用模拟简历。', 'One PDF, up to 2 MB. Use a mock résumé for the demo.'],
  resumeInvalid: ['请选择不超过 2 MB 的 PDF 文件。', 'Choose a PDF file no larger than 2 MB.'],
  resumeReadFailed: ['无法读取简历，请重新选择文件。', 'The résumé could not be read. Select the file again.'],
  resumeCurrent: ['已上传：{name}', 'Uploaded: {name}'],
  resumeRemove: ['移除已上传的简历', 'Remove the uploaded résumé'],
  resumeDownload: ['下载简历 PDF', 'Download résumé PDF'],
  listingVisibility: ['公开人才名片和已上传的简历', 'Publish talent profile and uploaded résumé'],
  talentCard: ['人才名片', 'Talent profile'],
  talentLocation: ['所在位置', 'Location'],
  showOnMap: ['在地图显示', 'Show on map'],
  googleDirections: ['Google Maps 路线', 'Google Maps directions'],
  demoDirectionsNote: ['路线终点使用当前演示点位。', 'Directions use the current demo point as the destination.'],
  locationApproximate: ['演示点位按城市或所选片区展示。', 'The demo marker uses the selected city or district.'],
  selectMapPoint: ['在地图上选点', 'Choose a map point'],
  selectedMapPoint: ['已选坐标 {lat}, {lon}', 'Selected coordinates {lat}, {lon}'],
  existingMapPoint: ['当前坐标 {lat}, {lon}', 'Current coordinates {lat}, {lon}'],
  companyAddress: ['企业地址', 'Company address'],
  publicAddress: ['公开地址', 'Public address'],
  addressExample: ['填写演示地址，如某产业园或交通站点', 'Enter a demo address, such as an industrial park or station'],
  projectOverview: ['项目概述', 'Project overview'],
  postedBy: ['发布企业', 'Posted by'],
  createCompanyFirst: ['请先登记一家企业，再发布项目。', 'Register a company before posting a project.'],
  opportunityDetails: ['机会详情', 'Opportunity details'],
  viewAndContact: ['查看厂家并联系', 'View and contact factory'],
  district: ['所在地区', 'District'],
  city: ['城市', 'City'],
  postOpportunity: ['发布外包', 'Post outsourcing request'],
  registerFactory: ['登记企业', 'Register company'],
  displayName: ['昵称', 'Display name'],
  role: ['身份', 'Role'],
  personalBio: ['个人简介', 'Personal bio'],
  portfolioLink: ['简历或作品集链接', 'Résumé or portfolio link'],
  factoryName: ['厂家名称', 'Factory name'],
  industry: ['行业', 'Industry'],
  category: ['产品分类', 'Product category'],
  primaryProduct: ['主营产品', 'Main product'],
  overview: ['简介', 'Overview'],
  contactExample: ['如 mock@factory.example', 'e.g. mock@factory.example'],
  shopPlatform: ['店铺平台', 'Shop platform'],
  shopLink: ['店铺链接', 'Shop link'],
  supportsCustomization: ['支持定制', 'Offers customization'],
  acceptsVisits: ['可到厂看样', 'Accepts factory visits'],
  postingAs: ['发布身份', 'Posting as'],
  opportunityType: ['需求类型', 'Opportunity type'],
  demoFactory: ['发布企业', 'Company'],
  title: ['标题', 'Title'],
  titleExample: ['例如：采购 50 把酒店餐椅', 'e.g. Source 50 hotel dining chairs'],
  details: ['需求详情', 'Details'],
  profile: ['个人资料', 'Profile'],
  publish: ['发布', 'Publish'],
  editProfile: ['编辑个人资料', 'Edit profile'],
  newFactory: ['登记一家企业', 'Register a company'],
  newOpportunity: ['发布外包需求', 'Post an outsourcing request'],
  outsourcingFocus: ['外包方向', 'Outsourcing focus'],
  outsourcingBrief: ['你需要什么帮助？', 'What do you need help with?'],
  outsourcingDeliverable: ['期望交付物（选填）', 'Expected deliverable (optional)'],
  titleUpgrade: ['例如：家具质检流程升级', 'e.g. Upgrade furniture quality checks'],
  titleExport: ['例如：家居产品出海推广', 'e.g. Market home goods overseas'],
  briefUpgrade: ['描述想改进的生产环节与当前问题', 'Describe the production step and what needs improvement'],
  briefExport: ['描述目标市场、产品与待完成的工作', 'Describe the target market, product, and work needed'],
  deliverableUpgrade: ['例如：试点质检报告', 'e.g. A quality inspection pilot report'],
  deliverableExport: ['例如：适合当地市场的产品页', 'e.g. A localized product page'],
  publishOutsourcing: ['发布外包需求', 'Publish request'],
  saveProfile: ['保存资料', 'Save profile'],
  publishDemo: ['发布模拟资料', 'Publish demo entry'],
  profileSaved: ['个人资料已保存', 'Profile saved'],
  demoPublished: ['模拟内容已发布', 'Demo entry published'],
  regionVerification: ['地区认证 · 模拟', 'Location verification · Demo'],
  verificationNote: ['认证后，你的模拟买家标记会出现在所选国家。', 'After verification, your demo buyer marker appears in the selected country.'],
  verifiedCountry: ['已认证 · {country}', 'Verified · {country}'],
  country: ['国家或地区', 'Country or region'],
  verify: ['模拟认证', 'Verify demo location'],
  verificationSaved: ['已更新地图上的买家位置', 'Your buyer location is updated on the globe'],
  verificationFailed: ['未能更新买家位置', 'Unable to update your buyer location'],
  requestFailed: ['操作失败，请重试。', 'The request failed. Please try again.'],
  formError: ['请检查表单后重试。', 'Check the form and try again.'],
  resourceMissing: ['未找到该内容。', 'This item could not be found.'],
  invalidLink: ['请输入有效的 HTTPS 链接', 'Enter a valid HTTPS link.']
};

const valueNames = {
  商用家具: 'Commercial furniture',
  软体家具: 'Upholstered furniture',
  实木家具: 'Solid wood furniture',
  电子制造: 'Electronics manufacturing',
  智能硬件: 'Smart hardware',
  零部件: 'Components',
  采购: 'Sourcing',
  招聘: 'Hiring',
  项目合作: 'Partnership',
  个人: 'Individual',
  厂家: 'Factory',
  乐从: 'Lecong',
  龙江: 'Longjiang',
  北滘: 'Beijiao',
  大良: 'Daliang',
  伦教: 'Lunjiao',
  陈村: 'Chencun',
  南庄: 'Nanzhuang',
  佛山: 'Foshan',
  淘宝: 'Taobao',
  抖音: 'Douyin',
  亚马逊: 'Amazon',
  待联系确认: 'Contact to confirm'
};

const preferenceKey = 'factory-map-language';
let language = 'zh';

try {
  if (globalThis.localStorage?.getItem(preferenceKey) === 'en') language = 'en';
} catch {}

export function getLanguage() {
  return language;
}

export function setLanguage(code) {
  language = code === 'en' ? 'en' : 'zh';
  if (globalThis.document) document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
  try {
    globalThis.localStorage?.setItem(preferenceKey, language);
  } catch {}
  return language;
}

export function t(key, values = {}) {
  const template = Object.hasOwn(copy, key) ? copy[key][language === 'en' ? 1 : 0] : key;
  return template.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

export function translateValue(value) {
  return language === 'en' && Object.hasOwn(valueNames, value) ? valueNames[value] : value;
}

export function localize(item, field) {
  if (language === 'en' && item?.en?.[field] != null) return item.en[field];
  return translateValue(item?.[field]);
}

export function translateError(message, status) {
  if (language === 'zh' && message) return message;
  if (message === '请输入有效的 HTTPS 链接') return t('invalidLink');
  if (status === 404) return t('resourceMissing');
  if (status >= 400 && status < 500) return t('formError');
  return t('requestFailed');
}
