import { articleProseComponents } from '@/components/articles/ArticleProse';

import Callout from './Callout';
import Figure from './Figure';
import Model3D from './Model3D';

export const mdxComponents = {
  ...articleProseComponents,
  Figure,
  Callout,
  Model3D
};
