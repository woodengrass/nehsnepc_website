const canonicalUrl = 'https://creativecommons.org/licenses/by-sa/4.0/';

export const ARTICLE_LICENSE = {
  name: 'CC BY-SA 4.0',
  canonicalUrl,
  summaryUrl: `${canonicalUrl}deed.zh-hant`,
  legalCodeUrl: `${canonicalUrl}legalcode.zh-hant`
} as const;

export const ARTICLE_LICENSE_NOTICE = `本文文字依 ${ARTICLE_LICENSE.name} 授權，可分享、改作及商業使用。封面與內文圖片另依各自的授權。`;
