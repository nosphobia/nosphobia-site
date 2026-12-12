/// <reference types="vite/client" />

declare module 'virtual:공개원고' {
  export const siteData: import('./공통/문서데이터.ts').공개목록;
  export const assetUrls: Record<string, string>;
}
