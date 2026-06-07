export const PLANS = {
  family: {
    title: "亲子健康周末",
    subtitle: "适合5岁孩子的户外活动 + 健康餐饮",
    duration: "5小时",
    people: "3人(2大1小)",
    budget: "¥300-400",
    steps: [
      {
        id: "f1",
        time: "14:00",
        endTime: "16:00",
        category: "亲子活动",
        title: "朝阳公园儿童游乐区",
        desc: "大型户外游乐设施,适合5岁儿童,有沙坑、滑梯、攀爬架等",
        image: "https://nocode.meituan.com/photo/search?keyword=playground,children&width=400&height=300&source=meituan",
        location: "朝阳公园南门",
        price: "免费入园",
        tags: ["户外", "亲子", "运动"],
        status: "ready",
        action: "已就绪,可直接前往"
      },
      {
        id: "f2",
        time: "16:30",
        endTime: "17:30",
        category: "下午茶",
        title: "元气森林轻食咖啡",
        desc: "主打低糖低脂健康餐饮,有儿童套餐和减脂沙拉",
        image: "https://nocode.meituan.com/photo/search?keyword=healthy,cafe,salad&width=400&height=300&source=meituan",
        location: "朝阳公园西门对面",
        price: "人均¥60",
        tags: ["健康", "轻食", "咖啡"],
        status: "ready",
        action: "无需预约,直接到店"
      },
      {
        id: "f3",
        time: "18:00",
        endTime: "19:00",
        category: "晚餐",
        title: "绿茵阁健康餐厅",
        desc: "专注健康饮食,有儿童营养餐和减脂套餐,食材新鲜",
        image: "https://nocode.meituan.com/photo/search?keyword=healthy,restaurant,vegetables&width=400&height=300&source=meituan",
        location: "三里屯SOHO 2号楼",
        price: "人均¥120",
        tags: ["健康", "营养", "家庭"],
        status: "booked",
        action: "已预订18:00,2大1小"
      }
    ]
  },
  friends: {
    title: "文艺青年聚会",
    subtitle: "看展 · 桌游 · 美食 · 小酌",
    duration: "6小时",
    people: "4人(2男2女)",
    budget: "¥500-700",
    steps: [
      {
        id: "fr1",
        time: "14:00",
        endTime: "16:00",
        category: "艺术展览",
        title: "798艺术区当代艺术展",
        desc: "本月新展「城市印象」,融合摄影、装置艺术,适合拍照打卡",
        image: "https://nocode.meituan.com/photo/search?keyword=art,gallery,exhibition&width=400&height=300&source=meituan",
        location: "798艺术区中心广场",
        price: "¥80/人",
        tags: ["艺术", "展览", "文艺"],
        status: "booked",
        action: "已购票,14:00场次"
      },
      {
        id: "fr2",
        time: "16:30",
        endTime: "18:30",
        category: "休闲娱乐",
        title: "猫空桌游咖啡馆",
        desc: "200+款桌游,有包间,环境舒适,适合朋友聚会",
        image: "https://nocode.meituan.com/photo/search?keyword=board,game,cafe&width=400&height=300&source=meituan",
        location: "三里屯太古里北区",
        price: "¥50/人(含饮品)",
        tags: ["桌游", "咖啡", "社交"],
        status: "booked",
        action: "已预订包间,16:30-18:30"
      },
      {
        id: "fr3",
        time: "19:00",
        endTime: "21:00",
        category: "晚餐",
        title: "炉小哥烤肉",
        desc: "人气烤肉店,肉质上乘,有特色调酒,氛围轻松",
        image: "https://nocode.meituan.com/photo/search?keyword=barbecue,restaurant,meat&width=400&height=300&source=meituan",
        location: "工体北路",
        price: "人均¥150",
        tags: ["烤肉", "聚餐", "小酌"],
        status: "queued",
        action: "已排队,预计19:00可入座"
      }
    ]
  }
};
