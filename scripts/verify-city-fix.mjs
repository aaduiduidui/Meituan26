import { ACTIVITIES } from "../src/data/activities.js";
import { filterByCity, citiesMatch } from "../src/lib/cityUtils.js";
import { parseDayCount, parseNaturalLanguageGoal } from "../src/lib/nluParser.js";
import {
  buildExecutionActions,
  buildRestaurantRepairActions,
  buildTicketRepairActions,
} from "../src/mock/executionTools.js";
const hangzhouText = "周末去杭州西湖逛逛，吃吃美食，拍拍照片";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateStepsCityInline(steps, city) {
  const foreignTitles = ["798艺术区", "TX淮海", "深业上城", "猫空桌游咖啡馆", "K11购物艺术中心"];
  const invalid = steps.filter((step) =>
    foreignTitles.some((name) => step.title?.includes(name))
  );
  return { allValid: invalid.length === 0, invalid };
}

function buildLocalPool(city, scene) {
  return filterByCity(ACTIVITIES, city).filter(
    (item) => !scene || item.suitableFor.includes(scene)
  );
}

async function run() {
  const dayCount = parseDayCount(hangzhouText);
  assert(dayCount === 2, `dayCount 应为 2，实际 ${dayCount}`);

  const parsed = parseNaturalLanguageGoal(hangzhouText);
  assert(parsed.fields.location.city === "杭州市", "应解析出杭州市");
  assert(parsed.fields.dayCount === 2, "fields.dayCount 应为 2");
  assert(parsed.fields.time?.startHour === 9, "多日默认开始 9 点");
  assert(parsed.fields.time?.endHour === 21, "多日默认结束 21 点");

  const hzPool = buildLocalPool("杭州市", "friends");
  assert(hzPool.length >= 4, `杭州活动池应 >=4，实际 ${hzPool.length}`);
  assert(!hzPool.some((item) => item.title.includes("798")), "杭州池不应含 798");
  assert(citiesMatch("杭州", "杭州市"), "城市名应等价");

  const simulatedWrongPlan = [
    { title: "798艺术区当代艺术展", location: "798" },
    { title: "TX淮海年轻力中心", location: "淮海中路" },
  ];
  assert(validateStepsCityInline(hzPool.slice(0, 3), "杭州市").allValid, "杭州池步骤应有效");
  assert(validateStepsCityInline(simulatedWrongPlan, "杭州市").invalid.length === 2, "应识别跨城步骤");

  const allCityFallback = ACTIVITIES.filter((a) => a.suitableFor.includes("friends"));
  const lockedPool = filterByCity(allCityFallback, "杭州市");
  assert(lockedPool.length > 0 && !lockedPool.some((a) => a.city === "北京"), "锁定城市后不应出现北京");

  const shPool = buildLocalPool("上海市", "friends");
  assert(shPool.length > 0, "上海池应有数据");
  assert(!shPool.some((item) => item.title.includes("西湖游船")), "上海池不应含西湖游船");

  const beijingPlan = {
    title: "北京亲子半日游",
    people: "3人",
    _params: { city: "北京市", people: "3人" },
    steps: [
      {
        title: "朝阳公园儿童游乐区",
        category: "户外",
        location: "朝阳公园南门",
        status: "book",
        action: "预约入场",
        price: "免费入园",
        time: "19:00",
        endTime: "20:00",
      },
    ],
  };
  const ticketAction = buildExecutionActions(beijingPlan).find((action) => action.type === "ticket");
  const ticketRepair = buildTicketRepairActions({ ...ticketAction, failureType: "no_tickets" })[0];
  assert(!ticketRepair.target.includes("上海"), `北京无票换场不应出现上海候选：${ticketRepair.target}`);
  assert(!ticketRepair.detail.includes("上海当代艺术馆"), "北京无票换场不应出现上海当代艺术馆");

  const hangzhouPlan = {
    title: "杭州朋友聚会",
    people: "3人",
    _params: { city: "杭州市", people: "3人" },
    steps: [
      {
        title: "楼外楼",
        category: "餐饮",
        location: "孤山路",
        action: "预约餐厅",
        price: "人均¥180",
        time: "18:00",
        endTime: "19:30",
      },
    ],
  };
  const restaurantAction = buildExecutionActions(hangzhouPlan).find((action) => action.type === "reservation");
  const restaurantRepair = buildRestaurantRepairActions({ ...restaurantAction, failureType: "no_seats" })[0];
  assert(!restaurantRepair.target.includes("新白鹿"), `杭州无座改约不应出现新白鹿：${restaurantRepair.target}`);
  assert(!restaurantRepair.detail.includes("上海"), "杭州无座改约不应出现上海候选");

  console.log("✅ 全部回归检查通过");
  console.log(`   - 杭州活动: ${hzPool.map((s) => s.title).join("、")}`);
}

run().catch((error) => {
  console.error("❌ 回归检查失败:", error.message);
  process.exit(1);
});
