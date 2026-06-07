import axios from "axios";

const DEEPSEEK_API_KEY = "sk-9b498245171c43abacca7a5552f6ff9e";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";

// 本地缓存
const cache = {
  districts: new Map(), // cityName -> districts[]
  streets: new Map(),   // districtKey -> streets[]
};

/**
 * 调用 DeepSeek API 获取指定城市的区县列表
 * @param {string} provinceName - 省份名称
 * @param {string} cityName - 城市名称
 */
export async function fetchDistrictsByAI(provinceName, cityName) {
  const cacheKey = `${provinceName}-${cityName}`;
  
  // 检查缓存
  if (cache.districts.has(cacheKey)) {
    console.log(`使用缓存的区县数据: ${cityName}`);
    return cache.districts.get(cacheKey);
  }

  const systemPrompt = `你是一个中国行政区划专家，熟悉国家标准行政区划代码。
请严格按照中国民政部公布的最新行政区划，列出指定城市下辖的所有区县（包括市辖区、县级市、县）。
只返回正式的行政区划名称，不要包含开发区、新区等非正式区划。

输出格式必须是严格的 JSON 数组，每个元素包含 code（行政区划代码）和 name（区县名称）：
[
  { "code": "330602", "name": "越城区" },
  { "code": "330603", "name": "柯桥区" },
  ...
]

注意：
1. 必须包含所有区县，不能遗漏
2. code 必须是6位数字的行政区划代码
3. name 必须是标准名称，不要简写
4. 按行政区划代码从小到大排序`;

  const userPrompt = `请列出${provinceName}${cityName}的所有区县，按标准行政区划格式返回JSON数组。`;

  try {
    console.log(`正在询问 DeepSeek: ${provinceName}${cityName}有哪些区县...`);
    
    const response = await axios.post(
      DEEPSEEK_API_URL,
      {
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.1, // 低温度确保结果稳定
        max_tokens: 2000
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${DEEPSEEK_API_KEY}`
        },
        timeout: 30000, // 30秒超时
      }
    );

    const content = response.data.choices[0].message.content;
    
    // 提取 JSON 部分
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/(\[[\s\S]*\])/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;
    
    let districts;
    try {
      districts = JSON.parse(jsonStr);
    } catch (e) {
      // 如果解析失败，尝试清理文本后重新解析
      const cleaned = jsonStr.replace(/[^\[\]\{\}",:\d\w\s\u4e00-\u9fa5-]/g, '');
      districts = JSON.parse(cleaned);
    }
    
    // 验证数据格式
    if (!Array.isArray(districts) || districts.length === 0) {
      throw new Error("返回的区县数据格式不正确");
    }
    
    // 确保每个区县都有 code 和 name
    const validDistricts = districts.filter(d => d.code && d.name && /^\d{6}$/.test(d.code));
    
    if (validDistricts.length === 0) {
      throw new Error("没有有效的区县数据");
    }
    
    // 按名称排序
    validDistricts.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    
    console.log(`DeepSeek 返回 ${cityName} 的 ${validDistricts.length} 个区县:`, validDistricts.map(d => d.name).join(', '));
    
    // 存入缓存
    cache.districts.set(cacheKey, validDistricts);
    return validDistricts;
    
  } catch (error) {
    console.error(`DeepSeek 获取${cityName}区县失败:`, error.message);
    throw new Error(`获取${cityName}区县信息失败: ${error.message}`);
  }
}

/**
 * 调用 DeepSeek API 获取指定区县的街道列表
 * @param {string} provinceName - 省份名称
 * @param {string} cityName - 城市名称
 * @param {string} districtName - 区县名称
 */
export async function fetchStreetsByAI(provinceName, cityName, districtName) {
  const cacheKey = `${provinceName}-${cityName}-${districtName}`;
  
  // 检查缓存
  if (cache.streets.has(cacheKey)) {
    console.log(`使用缓存的街道数据: ${districtName}`);
    return cache.streets.get(cacheKey);
  }

  const systemPrompt = `你是一个中国行政区划专家，熟悉国家标准行政区划。
请严格按照中国民政部公布的最新行政区划，列出指定区县下辖的所有街道（街道办事处）、镇、乡。

输出格式必须是严格的 JSON 数组，每个元素是街道/镇/乡的名称字符串：
[
  "塔山街道",
  "府山街道", 
  "北海街道",
  "鉴湖街道",
  "灵芝街道",
  "东浦街道",
  "马山镇",
  "斗门镇",
  ...
]

注意：
1. 必须包含所有街道、镇、乡，不能遗漏
2. 使用标准全称，如"塔山街道"而不是"塔山"
3. 先列街道，再列镇，最后列乡（如果存在）
4. 按名称拼音字母顺序排序`;

  const userPrompt = `请列出${provinceName}${cityName}${districtName}下辖的所有街道、镇、乡，按标准行政区划格式返回JSON数组。`;

  try {
    console.log(`正在询问 DeepSeek: ${provinceName}${cityName}${districtName}有哪些街道...`);
    
    const response = await axios.post(
      DEEPSEEK_API_URL,
      {
        model: "deepseek-chat",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.1,
        max_tokens: 2000
      },
      {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${DEEPSEEK_API_KEY}`
        },
        timeout: 30000,
      }
    );

    const content = response.data.choices[0].message.content;
    
    // 提取 JSON 部分
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) || content.match(/(\[[\s\S]*\])/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;
    
    let streets;
    try {
      streets = JSON.parse(jsonStr);
    } catch (e) {
      // 如果解析失败，尝试清理文本后重新解析
      const cleaned = jsonStr.replace(/[^\[\]",\s\w\u4e00-\u9fa5-]/g, '');
      streets = JSON.parse(cleaned);
    }
    
    // 验证数据格式
    if (!Array.isArray(streets) || streets.length === 0) {
      throw new Error("返回的街道数据格式不正确");
    }
    
    // 过滤掉无效数据
    const validStreets = streets.filter(s => typeof s === 'string' && s.trim().length > 0);
    
    if (validStreets.length === 0) {
      throw new Error("没有有效的街道数据");
    }
    
    // 按中文排序
    validStreets.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    
    console.log(`DeepSeek 返回 ${districtName} 的 ${validStreets.length} 个街道/镇/乡`);
    
    // 存入缓存
    cache.streets.set(cacheKey, validStreets);
    return validStreets;
    
  } catch (error) {
    console.error(`DeepSeek 获取${districtName}街道失败:`, error.message);
    throw new Error(`获取${districtName}街道信息失败: ${error.message}`);
  }
}

/**
 * 预加载街道数据
 */
export async function prefetchStreetsByAI(districts, provinceName, cityName) {
  const promises = districts.slice(0, 3).map(async (district) => {
    const cacheKey = `${provinceName}-${cityName}-${district.name}`;
    if (!cache.streets.has(cacheKey)) {
      try {
        await fetchStreetsByAI(provinceName, cityName, district.name);
      } catch (e) {
        console.warn(`预加载 ${district.name} 街道数据失败:`, e.message);
      }
    }
  });
  
  return Promise.allSettled(promises);
}

// 清除缓存
export function clearDivisionsCache() {
  cache.districts.clear();
  cache.streets.clear();
  console.log("行政区划缓存已清除");
}
