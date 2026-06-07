import { useQuery } from "@tanstack/react-query";
import { fetchStreetsByAI } from "@/services/divisionsService";

/**
 * 使用 DeepSeek AI 获取指定区县的街道列表
 * @param {string} districtCode - 区县编码（备用）
 * @param {string} districtName - 区县名称
 * @param {string} cityName - 城市名称
 * @param {string} provinceName - 省份名称
 */
export function useStreets(districtCode, districtName, cityName = "", provinceName = "") {
  return useQuery({
    queryKey: ["streets", provinceName, cityName, districtName],
    queryFn: () => fetchStreetsByAI(provinceName, cityName, districtName),
    enabled: !!provinceName && !!cityName && !!districtName,
    staleTime: 1000 * 60 * 60 * 24 * 30, // 30天
    cacheTime: 1000 * 60 * 60 * 24 * 30,
    retry: 2,
    retryDelay: 1000,
  });
}
