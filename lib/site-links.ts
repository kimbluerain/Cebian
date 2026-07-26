/**
 * site-links — 构造 cebian.catcat.work 上各页面的链接。
 *
 * 纯工具，读取 Cebian 当前生效的手动语言，可从任意上下文
 * （背景 SW / 侧边栏 / 设置页）导入。
 * 站点语言码为 `zh` / `zh-TW` / `en`（见 site/locales.config.mjs），这里把
 * Cebian 的有效应用语言映射到这三种之一。
 */
import { getEffectiveLocale } from '@/lib/i18n';
import type { AppLocale } from '@/lib/i18n-runtime';

const SITE_ORIGIN = 'https://cebian.catcat.work';

/** 把 UI 语言映射到站点的文档语言码：繁中 → `zh-TW`，其余中文 → `zh`，非中文 → `en`。 */
export function resolveDocsLang(locale: AppLocale): 'zh' | 'zh-TW' | 'en' {
  if (locale === 'zh_TW') return 'zh-TW';
  if (locale === 'zh_CN') return 'zh';
  return 'en';
}

/** 安装指南页（按 UI 语言）。 */
export function getInstallGuideUrl(): string {
  return `${SITE_ORIGIN}/${resolveDocsLang(getEffectiveLocale())}/docs/getting-started/installation/`;
}

/**
 * 更新日志页（按 UI 语言）。传入 `version` 时附带 `?v=<version>` 深链，
 * 站点会自动滚动并高亮对应版本卡片（version 不带 `v` 前缀，如 `1.3.3`）。
 */
export function getChangelogUrl(version?: string): string {
  const base = `${SITE_ORIGIN}/${resolveDocsLang(getEffectiveLocale())}/changelog/`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}
