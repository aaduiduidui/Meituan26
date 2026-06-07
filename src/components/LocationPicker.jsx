import { useState, useEffect, useMemo } from "react";
import { CheckCircle, MapPin, X } from "lucide-react";
import { PROVINCE_CITY_DATA } from "@/data/chinaProvincesCities";
import { useDistricts } from "@/hooks/useDistricts";
import { useStreets } from "@/hooks/useStreets";
import SelectField from "./SelectField";

const toOptions = (items = []) => items.map((item) => ({
  value: item.name || item,
  label: item.name || item,
}));

export default function LocationPicker({ value, onChange, onInteract, embedded = false }) {
  // 1️⃣ 首先定义所有 state
  const [province, setProvince] = useState(value?.province || "");
  const [city, setCity] = useState(value?.city || "");
  const [district, setDistrict] = useState(value?.district || "");
  const [street, setStreet] = useState(value?.street || "");

  // 2️⃣ 计算省份和城市数据（静态数据）
  const provinceData = useMemo(() =>
    PROVINCE_CITY_DATA.find(p => p.name === province),
    [province]
  );
  
  const cityData = useMemo(() => 
    provinceData?.cities.find(c => c.name === city),
    [provinceData, city]
  );

  const cityCode = cityData?.code || "";

  // 3️⃣ 调用自定义 Hooks - 使用 DeepSeek AI 获取区县数据
  const {
    districts,
    isLoading: isLoadingDistricts,
  } = useDistricts(cityCode, city, province, { prefetchStreets: true });

  // 4️⃣ 现在可以安全地使用 districts 计算 districtCode
  const districtData = useMemo(() => {
    return districts.find(d => d.name === district);
  }, [districts, district]);

  const districtCode = districtData?.code || "";

  // 5️⃣ 使用 DeepSeek AI 获取街道数据 - 传递完整的行政区划信息
  const { 
    data: streets, 
    isLoading: isLoadingStreets 
  } = useStreets(districtCode, district, city, province);

  // 当外部 value 变化时同步
  useEffect(() => {
    setProvince(value?.province || "");
    setCity(value?.city || "");
    setDistrict(value?.district || "");
    setStreet(value?.street || "");
  }, [value]);

  // 通知父组件变化
  useEffect(() => {
    onChange?.({ province, city, district, street });
  }, [province, city, district, street, onChange]);

  const selectedParts = [
    province,
    province !== city ? city : "",
    district,
    street,
  ].filter(Boolean);
  const hasSelectedLocation = selectedParts.length > 0;

  const handleClear = () => {
    onInteract?.();
    setProvince("");
    setCity("");
    setDistrict("");
    setStreet("");
  };

  return (
    <div className={embedded ? "space-y-3" : "rounded-2xl border-2 border-white/10 bg-white/[0.05] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.16)] backdrop-blur sm:rounded-3xl sm:p-4 sm:shadow-[0_18px_45px_rgba(0,0,0,0.18)]"}>
      {(!embedded || hasSelectedLocation) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {!embedded && (
            <label className="flex items-center gap-2 text-sm font-black uppercase text-magenta">
              <MapPin size={16} /> 选择地点
            </label>
          )}
          {embedded && hasSelectedLocation && (
            <p className="text-xs font-black text-white/45">当前位置</p>
          )}
        {hasSelectedLocation && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-black text-white/55 transition-colors hover:border-magenta/60 hover:text-white"
          >
            <X size={13} /> 清空
          </button>
        )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField
          label="省份"
          value={province}
          placeholder="选择省份"
          options={toOptions(PROVINCE_CITY_DATA)}
          onChange={(nextProvince) => {
            onInteract?.();
            setProvince(nextProvince);
            setCity("");
            setDistrict("");
            setStreet("");
          }}
          accent="magenta"
          icon={MapPin}
        />

        <SelectField
          label="城市"
          value={city}
          placeholder="选择城市"
          options={toOptions(provinceData?.cities)}
          onChange={(nextCity) => {
            onInteract?.();
            setCity(nextCity);
            setDistrict("");
            setStreet("");
          }}
          disabled={!province}
          accent="cyan"
          icon={MapPin}
        />

        <SelectField
          label="区县"
          value={district}
          placeholder={isLoadingDistricts ? "正在加载区县" : "选择区县"}
          options={toOptions(districts)}
          onChange={(nextDistrict) => {
            onInteract?.();
            setDistrict(nextDistrict);
            setStreet("");
          }}
          disabled={!city || isLoadingDistricts}
          loading={isLoadingDistricts}
          accent="yellow"
          icon={MapPin}
        />

        <SelectField
          label="街道"
          value={street}
          placeholder={isLoadingStreets ? "正在加载街道" : "街道/镇/乡（可选）"}
          options={toOptions(streets)}
          onChange={(nextStreet) => {
            onInteract?.();
            setStreet(nextStreet);
          }}
          disabled={!district || isLoadingStreets}
          loading={isLoadingStreets}
          accent="orange"
          icon={MapPin}
        />
      </div>

      {/* 已选地址展示 */}
      {hasSelectedLocation && (
        <div className="mt-3 rounded-2xl border border-neon-cyan/20 bg-cosmic/35 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-black text-white/50">
            <CheckCircle size={14} className="text-neon-cyan" /> 已选地点
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedParts.map((part) => (
              <span key={part} className="rounded-full bg-neon-cyan/10 px-3 py-1 text-xs font-black text-neon-cyan">
                {part}
              </span>
            ))}
          </div>
          {district && streets?.length === 0 && !isLoadingStreets && (
            <p className="mt-2 text-xs font-bold text-white/45">该区域暂无街道数据，可直接按区县规划。</p>
          )}
        </div>
      )}
    </div>
  );
}
