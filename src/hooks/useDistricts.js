import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchDistrictsByAI, prefetchStreetsByAI } from "@/services/divisionsService";

/**
 * 使用 DeepSeek AI 获取指定城市的区县列表
 * @param {string} cityCode - 城市编码（备用）
 * @param {string} cityName - 城市名称
 * @param {string} provinceName - 省份名称
 * @param {Object} options - 配置选项
 */
export function useDistricts(cityCode, cityName, provinceName = "", options = {}) {
  const queryClient = useQueryClient();
  const { prefetchStreets: shouldPrefetch = false } = options;

  const query = useQuery({
    queryKey: ["districts", provinceName, cityName],
    queryFn: () => fetchDistrictsByAI(provinceName, cityName),
    enabled: !!provinceName && !!cityName,
    staleTime: 1000 * 60 * 60* 24 * 30, // 30天，行政区划相对稳定
    cacheTime: 1000 * 60 * 60 * 24 * 30,
    retry: 2,
    retryDelay: 1000,
  });

  // 当区县数据加载完成后，预加载前几个区县的街道数据
  const prefetchDistrictStreets = async (districts) => {
    if (shouldPrefetch && districts && districts.length > 0) {
      await prefetchStreetsByAI(districts, provinceName, cityName);
      
      // 使用 React Query 的 prefetchQuery 缓存数据
      const prefetchPromises = districts.slice(0, 3).map(district => 
        queryClient.prefetchQuery({
          queryKey: ["streets", provinceName, cityName, district.name],
          queryFn: async () => {
            const { fetchStreetsByAI } = await import("@/services/divisionsService");
            return fetchStreetsByAI(provinceName, cityName, district.name);
          },
          staleTime: 1000 * 60 * 60 * 24 * 30,})
      );
      
      await Promise.allSettled(prefetchPromises);
    }
  };

  return {
    ...query,
    districts: query.data || [],
    prefetchDistrictStreets,
  };
}
