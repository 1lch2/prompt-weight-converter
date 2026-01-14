# Rules

## Tech stack

Vite, TypeScript, React 18

### Detailed requirements

- Function components and hooks only. No class components
- Each component is placed in a separate folder with same name. Exported by `index.ts`.
- Stylesheet, types, and internal components are placed under same directory.
- Internel components should be placed under `__internal__` folder under its parent component
  directory.
- Unit test file should be placed under `__tests__` folder under its parent component (or utils
  files) directory.

## Terminal

Use Windows powershell commands.

## Project Commands

All commands should be run using npm:

- `npm run dev` - Start development server with Vite
- `npm run build` - Type-check with TypeScript and build for production
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint to check code quality
- `npm run lint:fix` - Run ESLint and automatically fix issues
- `npm run type-check` - Run TypeScript type checking without emitting files
- `npm run test` - Run unit tests once with Vitest
- `npm run test:watch` - Run unit tests in watch mode
- `npm run test:ui` - Run unit tests with Vitest UI
- `npm run test:coverage` - Run unit tests with coverage report
