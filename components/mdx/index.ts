import { articleProseComponents } from '@/components/articles/ArticleProse';

import ArticleImage from './ArticleImage';
import Callout from './Callout';
import Figure from './Figure';
import Model3D from './Model3D';

export const mdxComponents = {
  ...articleProseComponents,
  img: ArticleImage,
  Figure,
  Callout,
  Model3D
};
