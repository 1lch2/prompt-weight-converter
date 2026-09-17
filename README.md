# Prompt Weight Converter

将 SD Web UI (包括 ComfyUI) 的括号权重格式转换为 Novel AI 的双冒号权重格式。

这是一个使用 **React + TypeScript + Vite** 构建的现代化 Web 应用。

## 功能

- ✅ 自动处理 Web UI 提示词中的转义小括号
- ✅ 自动去除下划线
- ✅ 自动为数字结尾的 tag 添加空格，防止被 NAI 理解为权重
- ✅ 双向转换（WebUI ↔ NAI）
- ✅ 实时预览转换结果
- ✅ TypeScript 类型安全
- ✅ 响应式设计，支持移动端

## 开发

### 环境要求

- Node.js 18+
- npm 或 yarn 或 pnpm

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

应用将在 http://localhost:5173 启动。

### 构建生产版本

```bash
npm run build
```

构建产物将输出到 `dist/` 目录。

### 预览生产版本

```bash
npm run preview
```

### 代码检查

```bash
# 运行 ESLint
npm run lint

# 自动修复 ESLint 错误
npm run lint:fix

# TypeScript 类型检查
npm run type-check
```

### 测试

```bash
# 运行所有测试
npm run test

# 监视模式运行测试
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage

# 使用 Vitest UI 运行测试
npm run test:ui
```

## 技术栈

- **前端框架**: React 19
- **构建工具**: Vite 7
- **语言**: TypeScript 5.9
- **代码规范**: ESLint 9 + Prettier
- **测试框架**: Vitest 4 + jsdom

## 转换规则

### WebUI → NAI

| WebUI 格式 | NAI 格式 | 说明 |
|------------|----------|------|
| `(cat:1.2)` | `1.2::cat::` | 带权重 |
| `(cat)` | `1.05::cat::` | 默认权重 1.05 |
| `(123abc:1.5)` | `1.5::123abc ::` | 含数字的标签添加空格 |
| `(a, b:1.2)` | `1.2::a, b::` | 多标签共享权重 |
| `(cat_dog:1.2)` | `1.2::cat dog::` | 下划线转空格 |
| `(cat\(test\):1.2)` | `1.2::cat(test)::` | 转义括号还原 |
| `<lora:example:0.8>` | (移除) | LoRA 标签被移除 |

### NAI → WebUI

| NAI 格式 | WebUI 格式 | 说明 |
|----------|------------|------|
| `1.2::cat::` | `(cat:1.2)` | 带权重 |
| `1.05::cat::` | `(cat)` | 默认权重省略 |
| `1.5::123abc ::` | `(123abc:1.5)` | 移除空格 |
| `1.2::a, b::` | `(a, b:1.2)` | 多标签共享权重 |
| `1.2::cat_dog::` | `(cat dog:1.2)` | 下划线转空格 |
| `1.2::cat(test)::` | `(cat \(test \):1.2)` | 括号转义 |
| `{cat}` | `(cat:1.1)` | 单层花括号 |
| `{{cat}}` | `(cat:1.21)` | 双层花括号 (1.1²) |
| `[cat]` | `(cat:0.9)` | 单层方括号 |
| `[[cat]]` | `(cat:0.81)` | 双层方括号 (0.9²) |
| `{{a, b}}` | `(a, b:1.21)` | 嵌套括号多标签 |

### 特殊处理

- **空格和逗号规范化**: 自动去除多余的空格和连续逗号
- **权重精度**: 自动格式化权重数值，去除不必要的尾随零
- **容错解析**: 支持权重后的多余逗号（如 `(zombie:1.4,)`）、正文中的加权组、相邻组、换行以及带正负号的权重
- **嵌套权重**: 将内外层权重相乘后输出；转义的小括号作为正文处理
- **往返转换**: 支持上述格式的双向转换；空白、下划线、LoRA 标签和嵌套写法会被规范化，不保证原文逐字还原
- **兼容约定**: 保留本工具原有的默认值：WebUI `()` 为 1.05，NAI `{}` 为 1.1、`[]` 为 0.9；NAI 双冒号组由下一个未转义的 `::` 结束

## 许可证

MIT
