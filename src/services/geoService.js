import axios from "axios";

// 高德地图API配置（需要申请Key）
const AMAP_KEY = import.meta.env.VITE_AMAP_KEY || ""; // 从环境变量读取
const AMAP_BASE_URL = "https://restapi.amap.com/v3/config/district";

// 本地缓存，避免重复请求
const cache = {
  districts: new Map(), // cityCode -> districts[]
  streets: new Map(),   // districtCode -> streets[]
};

/**
 * 获取指定城市的区县列表
 * @param {string} cityCode - 城市编码
 * @param {string} cityName - 城市名称（用于高德API查询）
 */
export async function fetchDistricts(cityCode, cityName) {
  // 检查缓存
  if (cache.districts.has(cityCode)) {
    return cache.districts.get(cityCode);
  }

  // 如果有高德Key，使用高德API
  if (AMAP_KEY) {
    try {
      // 优化1: 使用filter参数指定父级行政区，确保返回该城市下的区县
      // 优化2: keywords使用城市名，subdistrict=1获取下级
      const response = await axios.get(AMAP_BASE_URL, {
        params: {
          key: AMAP_KEY,
          keywords: cityName,           // 城市名称
          subdistrict: 1,               // 返回下一级行政区
          extensions: "base",           // 基本地址信息
          filter: `citycode=${cityCode}`, // 关键：通过filter确保只返回该城市的数据
          level: "city",                // 明确指定查询级别为城市
        },
        timeout: 10000, // 10秒超时
      });

      if (response.data.status === "1" && response.data.districts && response.data.districts.length > 0) {
        const cityDistrict = response.data.districts[0];
        
        // 确保返回的是区县级数据
        if (cityDistrict.districts && cityDistrict.districts.length > 0) {
          const districts = cityDistrict.districts
            .filter(d => d.level === "district") // 只保留区县级别
            .map(d => ({
              code: d.adcode,
              name: d.name,
              level: d.level,
            }))
            .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')); // 按中文排序
          
          // 存入缓存
          cache.districts.set(cityCode, districts);
          return districts;
        }
      }
      
      console.warn(`高德API未返回${cityName}的有效区县数据，尝试备用查询方式...`);
      
      // 备用方案：不使用filter，直接查询
      const backupResponse = await axios.get(AMAP_BASE_URL, {
        params: {
          key: AMAP_KEY,
          keywords: cityName,
          subdistrict: 1,
          extensions: "base",
        },
        timeout: 10000,
      });
      
      if (backupResponse.data.status === "1" && backupResponse.data.districts[0]?.districts) {
        const districts = backupResponse.data.districts[0].districts
          .filter(d => d.level === "district" || d.level === "district")
          .map(d => ({
            code: d.adcode,
            name: d.name,
            level: d.level,
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
        
        if (districts.length > 0) {
          cache.districts.set(cityCode, districts);
          return districts;
        }
      }
      
      throw new Error("高德API返回数据为空");
      
    } catch (error) {
      console.error(`高德API获取${cityName}的区县失败:`, error.message);
      // 继续执行Fallback
    }
  }

  // Fallback: 返回模拟数据（实际项目中可以连接自己的后端API）
  return fetchDistrictsMock(cityCode, cityName);
}

/**
 * 获取指定区县的街道列表
 * @param {string} districtCode - 区县编码
 * @param {string} districtName - 区县名称（用于高德API查询）
 * @param {string} cityName - 城市名称（可选，用于提高搜索准确性）
 */
export async function fetchStreets(districtCode, districtName, cityName = "") {
  // 检查缓存
  if (cache.streets.has(districtCode)) {
    return cache.streets.get(districtCode);
  }

  // 如果有高德Key，使用高德API
  if (AMAP_KEY) {
    try {
      // 优化1: 使用"城市+区县"作为关键词，避免同名区县混淆（如朝阳区可能是北京或长春）
      const searchKeyword = cityName ? `${cityName}${districtName}` : districtName;
      
      const response = await axios.get(AMAP_BASE_URL, {
        params: {
          key: AMAP_KEY,
          keywords: searchKeyword,          // 使用组合关键词提高准确性
          subdistrict: 1,                   // 返回下一级（街道/乡镇）
          extensions: "base",
          filter: `adcode=${districtCode}`, // 关键：通过adcode精确过滤
          level: "district",                // 明确指定查询级别为区县
        },
        timeout: 10000,
      });

      if (response.data.status === "1" && response.data.districts && response.data.districts.length > 0) {
        const district = response.data.districts[0];
        
        // 检查是否匹配目标区县
        if (district.adcode !== districtCode) {
          console.warn(`返回的adcode不匹配: 期望${districtCode}, 实际${district.adcode}，尝试精确匹配...`);
          // 尝试查找完全匹配的
          const exactMatch = response.data.districts.find(d => d.adcode === districtCode);
          if (exactMatch && exactMatch.districts) {
            const streets = exactMatch.districts
              .filter(d => d.level === "street" || d.level === "town") // 街道或乡镇
              .map(d => d.name)
              .sort((a, b) => a.localeCompare(b, 'zh-CN'));
            
            if (streets.length > 0) {
              cache.streets.set(districtCode, streets);
              return streets;
            }
          }
        }
        
        if (district.districts && district.districts.length > 0) {
          const streets = district.districts
            .filter(d => d.level === "street" || d.level === "town")
            .map(d => d.name)
            .sort((a, b) => a.localeCompare(b, 'zh-CN'));
          
          // 存入缓存
          cache.streets.set(districtCode, streets);
          return streets;
        } else {
          console.warn(`${districtName} 没有下级街道数据`);
          cache.streets.set(districtCode, []);
          return [];
        }
      }
      
      throw new Error("高德API返回数据为空");
      
    } catch (error) {
      console.error(`高德API获取${districtName}的街道失败:`, error.message);
      // 继续执行Fallback
    }
  }

  // Fallback: 返回模拟数据
  return fetchStreetsMock(districtCode, districtName);
}

/**
 * 预加载多个区县的街道数据（在后台静默加载）
 * @param {Array} districts - 区县列表 [{code, name}]
 * @param {string} cityName - 城市名称（可选）
 */
export async function prefetchStreets(districts, cityName = "") {
  const promises = districts.map(async (district) => {
    if (!cache.streets.has(district.code)) {
      try {
        await fetchStreets(district.code, district.name, cityName);
      } catch (e) {
        // 静默失败，不影响主流程
        console.warn(`预加载 ${district.name} 街道数据失败:`, e.message);
      }
    }
  });
  
  // 使用 Promise.allSettled 确保所有请求都完成，即使部分失败
  return Promise.allSettled(promises);
}

// ========== Mock 数据（用于演示或无API Key时） ==========

const mockDistrictsData = {
  // 北京市辖区
  "110100": [
    { code: "110101", name: "东城区" }, { code: "110102", name: "西城区" },
    { code: "110105", name: "朝阳区" }, { code: "110106", name: "丰台区" },
    { code: "110108", name: "海淀区" }, { code: "110107", name: "石景山区" },
    { code: "110109", name: "门头沟区" }, { code: "110111", name: "房山区" },
    { code: "110112", name: "通州区" }, { code: "110113", name: "顺义区" },
    { code: "110114", name: "昌平区" }, { code: "110115", name: "大兴区" },
    { code: "110116", name: "怀柔区" }, { code: "110117", name: "平谷区" },
    { code: "110118", name: "密云区" }, { code: "110119", name: "延庆区" }
  ],
  // 上海市辖区
  "310100": [
    { code: "310101", name: "黄浦区" }, { code: "310104", name: "徐汇区" },
    { code: "310105", name: "长宁区" }, { code: "310106", name: "静安区" },
    { code: "310107", name: "普陀区" }, { code: "310109", name: "虹口区" },
    { code: "310110", name: "杨浦区" }, { code: "310112", name: "闵行区" },
    { code: "310113", name: "宝山区" }, { code: "310114", name: "嘉定区" },
    { code: "310115", name: "浦东新区" }, { code: "310116", name: "金山区" },
    { code: "310117", name: "松江区" }, { code: "310118", name: "青浦区" },
    { code: "310120", name: "奉贤区" }, { code: "310151", name: "崇明区" }
  ],
  // 广州市
  "440100": [
    { code: "440103", name: "荔湾区" }, { code: "440104", name: "越秀区" },
    { code: "440105", name: "海珠区" }, { code: "440106", name: "天河区" },
    { code: "440111", name: "白云区" }, { code: "440112", name: "黄埔区" },
    { code: "440113", name: "番禺区" }, { code: "440114", name: "花都区" },
    { code: "440115", name: "南沙区" }, { code: "440117", name: "从化区" },
    { code: "440118", name: "增城区" }
  ],
  // 深圳市
  "440300": [
    { code: "440303", name: "罗湖区" }, { code: "440304", name: "福田区" },
    { code: "440305", name: "南山区" }, { code: "440306", name: "宝安区" },
    { code: "440307", name: "龙岗区" }, { code: "440308", name: "盐田区" },
    { code: "440309", name: "龙华区" }, { code: "440310", name: "坪山区" },
    { code: "440311", name: "光明区" }
  ],
  // 成都市
  "510100": [
    { code: "510104", name: "锦江区" }, { code: "510105", name: "青羊区" },
    { code: "510106", name: "金牛区" }, { code: "510107", name: "武侯区" },
    { code: "510108", name: "成华区" }, { code: "510112", name: "龙泉驿区" },
    { code: "510113", name: "青白江区" }, { code: "510114", name: "新都区" },
    { code: "510115", name: "温江区" }, { code: "510116", name: "双流区" },
    { code: "510117", name: "郫都区" }, { code: "510118", name: "新津区" }
  ],
  // 杭州市
  "330100": [
    { code: "330102", name: "上城区" }, { code: "330105", name: "拱墅区" },
    { code: "330106", name: "西湖区" }, { code: "330108", name: "滨江区" },
    { code: "330109", name: "萧山区" }, { code: "330110", name: "余杭区" },
    { code: "330111", name: "富阳区" }, { code: "330112", name: "临安区" },
    { code: "330113", name: "临平区" }, { code: "330114", name: "钱塘区" },
    { code: "330122", name: "桐庐县" }, { code: "330127", name: "淳安县" },
    { code: "330182", name: "建德市" }
  ]
};

const mockStreetsData = {
  // 北京朝阳区街道
  "110105": ["建外街道", "朝外街道", "呼家楼街道", "三里屯街道", "左家庄街道", "香河园街道", "和平街街道", "安贞街道", "亚运村街道", "小关街道"],
  // 上海浦东新区街道
  "310115": ["潍坊新村街道", "陆家嘴街道", "周家渡街道", "塘桥街道", "上钢新村街道", "南码头路街道", "沪东新村街道", "金杨新村街道", "洋泾街道", "浦兴路街道"],
  // 广州天河区街道
  "440106": ["五山街道", "员村街道", "车陂街道", "沙河街道", "石牌街道", "沙东街道", "天河南街道", "林和街道", "兴华街道", "棠下街道"],
  // 深圳南山区街道
  "440305": ["南头街道", "南山街道", "沙河街道", "蛇口街道", "招商街道", "粤海街道", "桃源街道", "西丽街道"],
  // 成都锦江区街道
  "510104": ["督院街街道", "盐市口街道", "春熙路街道", "书院街街道", "合江亭街道", "水井坊街道", "牛市口街道", "龙舟路街道"],
  // 杭州西湖区街道
  "330106": ["北山街道", "灵隐街道", "西溪街道", "翠苑街道", "文新街道", "古荡街道", "西湖街道", "转塘街道"]
};

async function fetchDistrictsMock(cityCode, cityName) {
  // 模拟网络延迟
  await new Promise(resolve => setTimeout(resolve, 200));
  
  const districts = mockDistrictsData[cityCode] || [
    { code: cityCode + "01", name: "中心区域" },
    { code: cityCode + "02", name: "东部新区" },
    { code: cityCode + "03", name: "南部片区" },
    { code: cityCode + "04", name: "西部开发区" }
  ];
  
  console.log(`使用Mock数据: ${cityName} 的 ${districts.length} 个区县`);
  cache.districts.set(cityCode, districts);
  return districts;
}

async function fetchStreetsMock(districtCode, districtName) {
  // 模拟网络延迟
  await new Promise(resolve => setTimeout(resolve, 150));
  
  const streets = mockStreetsData[districtCode] || [
    "人民路", "解放路", "建设大街", "中山大道", "和平路", "文化路", "工业大道"
  ];
  
  console.log(`使用Mock数据: ${districtName} 的 ${streets.length} 个街道`);
  cache.streets.set(districtCode, streets);
  return streets;
}

// 清除缓存（需要时调用）
export function clearGeoCache() {
  cache.districts.clear();
  cache.streets.clear();
  console.log("地理数据缓存已清除");
}
