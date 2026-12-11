import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

/**
 * KaTeX dựng regex nhận dạng lệnh (\frac, \sin...) từ chuỗi chứa ký tự
 * surrogate đứng lẻ ("[\uD800-\uDBFF]"). Bộ đóng gói của Vite 8 in sai các ký tự
 * này (thành "�d800"), khiến mọi công thức có lệnh LaTeX đều báo lỗi.
 * Viết lại thành "\\uD800": chuỗi giữ dạng escape, RegExp vẫn hiểu y như cũ.
 */
const katexSurrogateFix = (): Plugin => ({
  name: "katex-surrogate-fix",
  enforce: "pre",
  transform(code, id) {
    if (!/[\\/]katex[\\/]dist[\\/]katex\.m?js$/.test(id.split("?")[0])) return;
    return {
      code: code.replace(/\\u(D[89A-F][0-9A-F]{2})/gi, "\\\\u$1"),
      map: null,
    };
  },
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [katexSurrogateFix(), react(), tailwindcss()],
  // Chế độ dev đóng gói sẵn thư viện (react-katex kèm katex) bằng bộ khác,
  // không qua plugins ở trên -> gắn thêm vào đây.
  optimizeDeps: {
    rolldownOptions: {
      plugins: [katexSurrogateFix()],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
