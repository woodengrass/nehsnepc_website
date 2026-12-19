import { articleProseComponents } from '@/components/articles/ArticleProse';
import { articleImageSet } from '@/lib/article-images';

import ArticleImage from './ArticleImage';
import Callout from './Callout';
import { createArticleFigures } from './Figure';
import Model3D from './Model3D';

export const mdxComponents = {
  ...articleProseComponents,
  img: ArticleImage,
  ...createArticleFigures(ArticleImage, articleImageSet),
  Callout,
  Model3D
};
