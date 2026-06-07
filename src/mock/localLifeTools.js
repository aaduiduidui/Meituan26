import { filterByCity, normalizeCityName } from "@/lib/cityUtils";

const photo = (keyword) => `https://nocode.meituan.com/photo/search?keyword=${encodeURIComponent(keyword)}&width=400&height=300`;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SHANGHAI_ACTIVITIES = [
  {
    id: "mock-sh-museum",
    city: "上海市",
    area: "人民广场",
    category: "文化",
    title: "上海博物馆",
    desc: "室内看展，地铁直达，适合轻松逛一到两小时",
    location: "黄浦区人民大道201号",
    priceValue: 0,
    price: "免费预约",
    duration: 90,
    tags: ["室内", "文化", "地铁直达"],
    suitableFor: ["friends", "family", "couple", "solo"],
    opening: [9, 17],
    ticketStock: 28,
    image: photo("上海博物馆"),
  },
  {
    id: "mock-sh-nanjing-road",
    city: "上海市",
    area: "南京东路",
    category: "休闲",
    title: "南京路步行街",
    desc: "市中心步行街，适合碰头、拍照和轻量逛街",
    location: "黄浦区南京东路",
    priceValue: 0,
    price: "免费",
    duration: 75,
    tags: ["地铁", "逛街", "轻松"],
    suitableFor: ["friends", "couple", "family", "solo"],
    opening: [10, 22],
    ticketStock: 999,
    image: photo("南京路步行街"),
  },
  {
    id: "mock-sh-yuyuan",
    city: "上海市",
    area: "豫园",
    category: "休闲",
    title: "豫园商城",
    desc: "老城厢氛围浓，适合傍晚逛吃和拍照",
    location: "黄浦区方浜中路265号",
    priceValue: 0,
    price: "免费",
    duration: 80,
    tags: ["逛吃", "夜景", "地铁"],
    suitableFor: ["friends", "couple", "family"],
    opening: [10, 22],
    ticketStock: 999,
    image: photo("豫园商城"),
  },
  {
    id: "mock-sh-psa",
    city: "上海市",
    area: "人民广场",
    category: "文化",
    title: "上海当代艺术馆",
    desc: "室内展览，强度低，适合朋友边看边聊",
    location: "黄浦区南京西路231号",
    priceValue: 80,
    price: "约¥80/人",
    duration: 90,
    tags: ["室内", "艺术", "低强度"],
    suitableFor: ["friends", "couple", "solo"],
    opening: [10, 21],
    ticketStock: 12,
    image: photo("上海当代艺术馆"),
  },
  {
    id: "mock-sh-lujiazui",
    city: "上海市",
    area: "陆家嘴",
    category: "休闲",
    title: "陆家嘴滨江步道",
    desc: "晚间江景路线，适合饭后散步，地铁可达",
    location: "浦东新区滨江大道",
    priceValue: 0,
    price: "免费",
    duration: 60,
    tags: ["夜景", "散步", "地铁"],
    suitableFor: ["friends", "couple", "family", "solo"],
    opening: [0, 24],
    ticketStock: 999,
    image: photo("陆家嘴滨江"),
  },
];

const HANGZHOU_ACTIVITIES = [
  {
    id: "mock-hz-westlake-boat",
    city: "杭州市",
    area: "西湖",
    category: "户外",
    title: "西湖游船",
    desc: "泛舟西湖看三潭印月，经典湖景体验",
    location: "西湖景区湖滨码头",
    priceValue: 55,
    price: "约¥55/人",
    duration: 90,
    tags: ["湖景", "户外", "拍照"],
    suitableFor: ["friends", "family", "couple", "solo"],
    opening: [8, 17],
    ticketStock: 40,
    image: photo("west lake boat"),
  },
  {
    id: "mock-hz-broken-bridge",
    city: "杭州市",
    area: "西湖",
    category: "户外",
    title: "断桥残雪漫步",
    desc: "西湖标志性景点，适合清晨或傍晚拍照",
    location: "西湖区北山街断桥",
    priceValue: 0,
    price: "免费",
    duration: 60,
    tags: ["湖景", "散步", "拍照"],
    suitableFor: ["friends", "couple", "family", "solo"],
    opening: [0, 24],
    ticketStock: 999,
    image: photo("broken bridge west lake"),
  },
  {
    id: "mock-hz-lingyin",
    city: "杭州市",
    area: "灵隐",
    category: "文化",
    title: "灵隐寺",
    desc: "千年古刹，雨天可搭配飞来峰石窟",
    location: "西湖区灵隐路法云弄1号",
    priceValue: 75,
    price: "约¥75/人",
    duration: 120,
    tags: ["寺庙", "文化", "安静"],
    suitableFor: ["solo", "couple", "family", "friends"],
    opening: [7, 18],
    ticketStock: 50,
    image: photo("lingyin temple"),
  },
  {
    id: "mock-hz-hefang",
    city: "杭州市",
    area: "河坊街",
    category: "休闲",
    title: "河坊街逛吃",
    desc: "南宋御街风情，小吃与手作云集",
    location: "上城区河坊街",
    priceValue: 50,
    price: "约¥50/人",
    duration: 90,
    tags: ["逛吃", "老街", "拍照"],
    suitableFor: ["friends", "family", "couple"],
    opening: [10, 22],
    ticketStock: 999,
    image: photo("hefang street hangzhou"),
  },
  {
    id: "mock-hz-tea-museum",
    city: "杭州市",
    area: "龙井",
    category: "文化",
    title: "中国茶叶博物馆",
    desc: "室内茶文化体验，雨天友好",
    location: "西湖区龙井路双峰村",
    priceValue: 0,
    price: "免费",
    duration: 90,
    tags: ["室内", "文化", "亲子"],
    suitableFor: ["family", "couple", "solo", "friends"],
    opening: [9, 17],
    ticketStock: 999,
    image: photo("tea museum"),
  },
  {
    id: "mock-hz-liangzhu",
    city: "杭州市",
    area: "良渚",
    category: "文化",
    title: "良渚博物院",
    desc: "五千年文明展，建筑本身就是艺术品",
    location: "余杭区良渚街道美丽洲路1号",
    priceValue: 0,
    price: "免费预约",
    duration: 120,
    tags: ["室内", "文化", "建筑"],
    suitableFor: ["couple", "family", "solo", "friends"],
    opening: [9, 17],
    ticketStock: 30,
    image: photo("liangzhu museum"),
  },
];

const HANGZHOU_RESTAURANTS = [
  {
    id: "mock-hz-louwalou",
    city: "杭州市",
    area: "西湖",
    category: "餐饮",
    title: "楼外楼（孤山店）",
    desc: "西湖醋鱼招牌，百年杭帮菜老字号",
    location: "西湖区孤山路30号",
    priceValue: 180,
    price: "约¥180/人",
    duration: 90,
    seats: 12,
    queueMinutes: 20,
    tags: ["杭帮菜", "老字号", "湖景"],
    suitableFor: ["friends", "family", "couple"],
    opening: [11, 21],
    image: photo("lou wai lou hangzhou"),
  },
  {
    id: "mock-hz-grandma",
    city: "杭州市",
    area: "西湖",
    category: "餐饮",
    title: "外婆家（西湖店）",
    desc: "杭帮菜连锁，口味稳定人均友好",
    location: "西湖区延安路258号",
    priceValue: 80,
    price: "约¥80/人",
    duration: 75,
    seats: 16,
    queueMinutes: 12,
    tags: ["杭帮菜", "聚餐", "可预约"],
    suitableFor: ["friends", "family", "couple"],
    opening: [11, 21],
    image: photo("grandma restaurant hangzhou"),
  },
  {
    id: "mock-hz-zhiweiguan",
    city: "杭州市",
    area: "河坊街",
    category: "餐饮",
    title: "知味观（河坊街店）",
    desc: "小笼与糕点，适合早午餐或下午茶",
    location: "上城区河坊街85号",
    priceValue: 60,
    price: "约¥60/人",
    duration: 60,
    seats: 20,
    queueMinutes: 8,
    tags: ["小吃", "本帮", "预算友好"],
    suitableFor: ["friends", "family", "couple", "solo"],
    opening: [7, 21],
    image: photo("zhweiguan hangzhou"),
  },
];

const SHANGHAI_RESTAURANTS = [
  {
    id: "mock-sh-dahuchun",
    city: "上海市",
    area: "南京东路",
    category: "餐饮",
    title: "大壶春（云南南路店）",
    desc: "老上海生煎，人均友好，离人民广场和南京东路近",
    location: "黄浦区云南南路89号",
    priceValue: 45,
    price: "约¥45/人",
    duration: 60,
    seats: 10,
    queueMinutes: 10,
    tags: ["本帮小吃", "预算友好", "地铁"],
    suitableFor: ["friends", "family", "couple", "solo"],
    opening: [10, 21],
    image: photo("大壶春 生煎"),
  },
  {
    id: "mock-sh-laozhengxing",
    city: "上海市",
    area: "人民广场",
    category: "餐饮",
    title: "老正兴菜馆",
    desc: "本帮菜老字号，适合正式一点的朋友晚餐",
    location: "黄浦区福州路556号",
    priceValue: 95,
    price: "约¥95/人",
    duration: 75,
    seats: 8,
    queueMinutes: 15,
    tags: ["本帮菜", "可预约", "不辣"],
    suitableFor: ["friends", "family", "couple"],
    opening: [11, 21],
    image: photo("老正兴菜馆"),
  },
  {
    id: "mock-sh-xinbailu",
    city: "上海市",
    area: "南京东路",
    category: "餐饮",
    title: "新白鹿餐厅（南京东路店）",
    desc: "江浙口味，选择多，适合不想吃辣的晚餐",
    location: "黄浦区南京东路步行街",
    priceValue: 75,
    price: "约¥75/人",
    duration: 70,
    seats: 14,
    queueMinutes: 8,
    tags: ["江浙菜", "不辣", "可预约"],
    suitableFor: ["friends", "family", "couple"],
    opening: [11, 22],
    image: photo("新白鹿餐厅"),
  },
];

const CITY_POI_REGISTRY = {
  上海市: SHANGHAI_ACTIVITIES,
  杭州市: HANGZHOU_ACTIVITIES,
};

const CITY_RESTAURANT_REGISTRY = {
  上海市: SHANGHAI_RESTAURANTS,
  杭州市: HANGZHOU_RESTAURANTS,
};

const TRAVEL_MATRIX = {
  "复旦大学江湾校区": {
    "人民广场": 36,
    "南京东路": 39,
    "豫园": 43,
    "陆家嘴": 48,
  },
  "复旦大学张江校区": {
    "人民广场": 45,
    "南京东路": 42,
    "豫园": 40,
    "陆家嘴": 28,
  },
};

const WEATHER_PROFILES = {
  "上海市": {
    current: { temperature: 22, condition: "多云", humidity: 65, wind: 12, icon: "cloud" },
    daily: [
      { day: "今天", condition: "多云", high: 25, low: 18, icon: "cloud" },
      { day: "明天", condition: "晴朗", high: 27, low: 19, icon: "sun" },
      { day: "后天", condition: "小雨", high: 23, low: 17, icon: "rain" },
    ],
    advice: "天气较舒适，适合轻量户外；傍晚可保留室内备选。",
    outdoorScore: 76,
    rainRisk: 35,
  },
  "北京市": {
    current: { temperature: 24, condition: "晴朗", humidity: 42, wind: 10, icon: "sun" },
    daily: [
      { day: "今天", condition: "晴朗", high: 28, low: 18, icon: "sun" },
      { day: "明天", condition: "多云", high: 27, low: 17, icon: "cloud" },
      { day: "后天", condition: "阵雨", high: 24, low: 16, icon: "rain" },
    ],
    advice: "天气适合户外活动，建议带水和防晒用品。",
    outdoorScore: 86,
    rainRisk: 15,
  },
  "广州市": {
    current: { temperature: 29, condition: "阵雨", humidity: 78, wind: 14, icon: "rain" },
    daily: [
      { day: "今天", condition: "阵雨", high: 31, low: 25, icon: "rain" },
      { day: "明天", condition: "雷阵雨", high: 30, low: 24, icon: "rain" },
      { day: "后天", condition: "多云", high: 32, low: 25, icon: "cloud" },
    ],
    advice: "有降雨概率，优先选择室内场馆和商圈，随身带伞。",
    outdoorScore: 42,
    rainRisk: 72,
  },
  "深圳市": {
    current: { temperature: 28, condition: "多云", humidity: 70, wind: 16, icon: "cloud" },
    daily: [
      { day: "今天", condition: "多云", high: 31, low: 24, icon: "cloud" },
      { day: "明天", condition: "小雨", high: 29, low: 23, icon: "rain" },
      { day: "后天", condition: "晴朗", high: 32, low: 24, icon: "sun" },
    ],
    advice: "天气闷热，户外行程建议控制时长，穿插室内休息。",
    outdoorScore: 62,
    rainRisk: 45,
  },
  "杭州市": {
    current: { temperature: 23, condition: "小雨", humidity: 73, wind: 9, icon: "rain" },
    daily: [
      { day: "今天", condition: "小雨", high: 24, low: 18, icon: "rain" },
      { day: "明天", condition: "多云", high: 26, low: 18, icon: "cloud" },
      { day: "后天", condition: "晴朗", high: 28, low: 19, icon: "sun" },
    ],
    advice: "雨天建议减少长时间户外，优先安排博物馆、茶馆和室内餐饮。",
    outdoorScore: 46,
    rainRisk: 68,
  },
};

async function runTool(name, summaryBuilder, fn) {
  const started = Date.now();
  await delay(120);
  const data = await fn();
  const durationMs = Date.now() - started;

  return {
    data,
    log: {
      id: name,
      name,
      status: "success",
      durationMs,
      summary: summaryBuilder(data),
    },
  };
}

function getCityActivities(city) {
  const normalized = normalizeCityName(city) || "上海市";
  return CITY_POI_REGISTRY[normalized] || [];
}

function getCityRestaurants(city) {
  const normalized = normalizeCityName(city) || "上海市";
  return CITY_RESTAURANT_REGISTRY[normalized] || [];
}

function getOriginTravel(origin, area) {
  return TRAVEL_MATRIX[origin.name]?.[area] || 35;
}

export async function searchPOI({ city, scene }) {
  return runTool(
    "searchPOI",
    (items) => `找到 ${items.length} 个活动候选，优先保留地铁可达与低强度地点`,
    async () => filterByCity(getCityActivities(city), city)
      .filter((item) => !scene || item.suitableFor.includes(scene))
  );
}

export async function getWeatherForecast({ city }) {
  return runTool(
    "getWeatherForecast",
    (forecast) => `${forecast.city}天气：${forecast.current.condition} ${forecast.current.temperature}°C，${forecast.advice}`,
    async () => {
      const normalizedCity = normalizeCityName(city);
      const profile = WEATHER_PROFILES[normalizedCity] || WEATHER_PROFILES["上海市"];
      return {
        city: normalizedCity,
        ...profile,
      };
    }
  );
}

export async function searchRestaurants({ city, budgetPerPerson = 100 }) {
  return runTool(
    "searchRestaurants",
    (items) => `找到 ${items.length} 个预算内餐厅，人均上限按 ¥${budgetPerPerson} 估算`,
    async () => filterByCity(getCityRestaurants(city), city)
      .filter((item) => item.priceValue <= Math.max(budgetPerPerson * 1.2, 60))
  );
}

export function getMockPOIList(city) {
  return [...getCityActivities(city), ...getCityRestaurants(city)];
}

export async function estimateTravelTime({ originLocations = [], candidates = [] }) {
  return runTool(
    "estimateTravelTime",
    (items) => `已估算 ${items.length} 个地点的地铁通勤，按双方平均耗时和差值排序`,
    async () => candidates.map((item) => {
      const times = originLocations.length
        ? originLocations.map((origin) => ({
            origin: origin.name,
            minutes: getOriginTravel(origin, item.area),
          }))
        : [{ origin: "默认出发点", minutes: 20 }];
      const avgMinutes = Math.round(times.reduce((sum, entry) => sum + entry.minutes, 0) / times.length);
      const values = times.map((entry) => entry.minutes);
      const balanceGap = Math.max(...values) - Math.min(...values);

      return {
        ...item,
        travel: {
          times,
          avgMinutes,
          balanceGap,
        },
      };
    }).sort((a, b) => (a.travel.avgMinutes + a.travel.balanceGap) - (b.travel.avgMinutes + b.travel.balanceGap))
  );
}

export async function checkOpeningHours({ items = [], startHour, endHour }) {
  return runTool(
    "checkOpeningHours",
    (result) => `${result.length} 个地点营业时间覆盖当前行程窗口`,
    async () => items.filter((item) => item.opening[0] <= Math.min(startHour, 18) && item.opening[1] >= Math.min(endHour, 22))
  );
}

export async function checkTicketAvailability({ items = [] }) {
  return runTool(
    "checkTicketAvailability",
    (result) => `${result.length} 个活动票务/入场状态可用`,
    async () => items.filter((item) => item.ticketStock === undefined || item.ticketStock > 0)
  );
}

export async function checkRestaurantSeats({ restaurants = [], peopleCount = 2 }) {
  return runTool(
    "checkRestaurantSeats",
    (result) => `${result.length} 家餐厅当前可接待 ${peopleCount} 人`,
    async () => restaurants.filter((item) => item.seats >= peopleCount)
  );
}
