import axios from "axios";

/**
 * DeepSeek API 客户端封装
 * 提供统一的 DeepSeek Chat API 调用接口
 */

const DEEPSEEK_API_KEY = import.meta.env.VITE_DEEPSEEK_API_KEY || "sk-9b498245171c43abacca7a5552f6ff9e";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";

/**
 * 调用 DeepSeek Chat Completion API
 * @param {Object} requestBody - 请求体，包含 model、messages、temperature、max_tokens 等参数
 * @param {Object} options - 可选配置
 * @param {number} options.timeout - 请求超时时间（毫秒），默认 30000ms
 * @param {number} options.maxRetries - 最大重试次数，默认 2
 * @param {number} options.retryDelay - 重试延迟（毫秒），默认 1000ms
 * @returns {Promise<Object>} 返回 API 响应对象
 * @throws {Error} 当请求失败或超过最大重试次数时抛出错误
 */
export async function requestDeepSeekChat(requestBody, options = {}) {
  const {
    timeout = 30000,
    maxRetries = 2,
    retryDelay = 1000,
  } = options;

  // 验证必需参数
  if (!requestBody || !requestBody.model || !requestBody.messages) {
    throw new Error("DeepSeek API 请求缺少必需参数: model 和 messages 是必需的");
  }

  // 验证 API Key
  if (!DEEPSEEK_API_KEY || DEEPSEEK_API_KEY === "your-api-key") {
    console.warn("DeepSeek API Key 未配置或使用默认值，请在.env 文件中设置VITE_DEEPSEEK_API_KEY");
  }

  let lastError = null;
  
  // 重试逻辑
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      console.log(`DeepSeek API 调用 (尝试 ${attempt + 1}/${maxRetries + 1}):`, {
        model: requestBody.model,
        messagesCount: requestBody.messages.length,
        temperature: requestBody.temperature,
        max_tokens: requestBody.max_tokens,
      });

      const response = await axios.post(
        DEEPSEEK_API_URL,
        {
          ...requestBody,
          // 确保必需字段存在
          model: requestBody.model || "deepseek-chat",
          stream: false, // 强制非流式响应
        },
        {
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${DEEPSEEK_API_KEY}`,
          },
          timeout,
        }
      );

      // 验证响应格式
      if (!response.data || !response.data.choices || !Array.isArray(response.data.choices)) {
        throw new Error("DeepSeek API 返回格式不正确:缺少 choices 数组");
      }

      if (response.data.choices.length === 0) {
        throw new Error("DeepSeek API 返回空的choices 数组");
      }

      if (!response.data.choices[0].message || !response.data.choices[0].message.content) {
        throw new Error("DeepSeek API 返回格式不正确: 缺少 message.content");
      }

      console.log("DeepSeek API 调用成功:", {
        usage: response.data.usage,
        finishReason: response.data.choices[0].finish_reason,});

      return response;

    } catch (error) {
      lastError = error;
      
      // 处理不同类型的错误
      if (error.code === "ECONNABORTED") {
        console.error(`DeepSeek API 请求超时 (${timeout}ms)，尝试 ${attempt + 1}/${maxRetries + 1}`);} else if (error.response) {
        // HTTP错误响应
        const status = error.response.status;
        const errorMessage = error.response.data?.error?.message || "未知错误";
        
        console.error(`DeepSeek API 返回错误 (HTTP ${status}):`, errorMessage);
        
        // 某些错误不应重试（如认证失败、参数错误）
        if (status === 401 || status === 400 || status === 403) {
          throw new Error(`DeepSeek API 调用失败 (HTTP ${status}): ${errorMessage}`);
        }
        
        // 速率限制错误（429），应该等待更长时间后重试
        if (status === 429) {
          const retryAfter = error.response.headers['retry-after'];
          const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : retryDelay * 2;
          console.warn(`遇到速率限制，等待 ${waitTime}ms 后重试...`);
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, waitTime));
            continue;
          }
        }
        
        // 服务器错误（5xx）可以重试
        if (status >= 500) {
          console.warn(`服务器错误 (${status})，${attempt< maxRetries ? "准备重试" : "已达最大重试次数"}`);}
      } else if (error.request) {
        // 网络错误（请求已发送但未收到响应）
        console.error("DeepSeek API 网络错误: 未收到响应");
      } else {
        // 其他错误
        console.error("DeepSeek API 调用失败:", error.message);
      }

      // 如果还有重试机会，等待后继续
      if (attempt < maxRetries) {
        console.log(`等待 ${retryDelay}ms 后重试...`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
  }

  // 所有重试都失败后，抛出最后一个错误
  const errorMessage = lastError?.response?.data?.error?.message 
    || lastError?.message 
    || "DeepSeek API 调用失败";
  
  throw new Error(`DeepSeek API 调用失败（已重试 ${maxRetries} 次）: ${errorMessage}`);
}

/**
 * 流式调用 DeepSeek Chat API（预留接口，暂未实现）
 * @param {Object} requestBody - 请求体
 * @param {Function} onChunk - 每次收到数据块时的回调函数
 * @param {Object} options - 可选配置
 * @returns {Promise<void>}
 */
export async function requestDeepSeekChatStream(requestBody, onChunk, options = {}) {
  // 流式实现预留
  throw new Error("DeepSeek 流式 API 调用暂未实现");
}

/**
 * 获取 DeepSeek 模型列表（工具函数）
 * @returns {Array<string>} 支持的模型列表
 */
export function getSupportedModels() {
  return [
    "deepseek-chat",
    "deepseek-coder",
  ];
}

/**
 * 验证 DeepSeek API Key是否有效
 * @returns {Promise<boolean>} API Key 是否有效
 */
export async function validateApiKey() {
  try {
    await requestDeepSeekChat(
      {
        model: "deepseek-chat",
        messages: [{ role: "user", content: "test" }],
        max_tokens: 5,
      },
      { timeout: 10000, maxRetries: 0 }
    );
    return true;
  } catch (error) {
    if (error.response?.status === 401) {
      return false;
    }
    // 其他错误（如网络问题）不能确定 API Key 是否有效
    console.warn("无法验证 API Key:", error.message);
    return null;
  }
}
