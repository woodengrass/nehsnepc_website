import fs from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';
import { NodeIO, Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, getGLPrimitiveCount, prune, resample, textureCompress } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Sources stay out of public/ so only optimized models are deployed.
const inputDirectory = path.join(projectRoot, 'assets', 'models');
const outputDirectory = path.join(projectRoot, 'public', 'models', 'opt');
const MODEL_SIZE_TARGET_BYTES = 2_000_000;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule()
  });

await mkdir(outputDirectory, { recursive: true });

const files = fs.existsSync(inputDirectory)
  ? fs.readdirSync(inputDirectory).filter((fileName) => /\.glb$/i.test(fileName))
  : [];

if (files.length === 0) {
  console.log('No .glb files found in assets/models/ — nothing to do.');
  process.exit(0);
}

for (const fileName of files) {
  const inputPath = path.join(inputDirectory, fileName);
  const outputPath = path.join(outputDirectory, fileName);
  const document = await io.read(inputPath);

  await document.transform(
    dedup(),
    prune(),
    resample(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048] })
  );

  // Draco 壓縮網格；寫出後由 <Model3D> 於文章內互動旋轉。
  document.createExtension(KHRDracoMeshCompression).setRequired(true);
  await io.write(outputPath, document);

  const sourceSize = fs.statSync(inputPath).size;
  const outputSize = fs.statSync(outputPath).size;
  const root = document.getRoot();
  let triangles = 0;
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMode() >= Primitive.Mode.TRIANGLES) {
        triangles += getGLPrimitiveCount(primitive);
      }
    }
  }
  let texturePixels = 0;
  for (const texture of root.listTextures()) {
    const [width, height] = texture.getSize() ?? [0, 0];
    texturePixels += width * height;
  }
  console.log(
    `${fileName}: ${(sourceSize / 1_000_000).toFixed(2)} MB -> ${(outputSize / 1_000_000).toFixed(2)} MB ` +
    `(target: ${MODEL_SIZE_TARGET_BYTES / 1_000_000} MB); ${triangles} triangles; ${texturePixels} texture pixels`
  );
  if (outputSize > MODEL_SIZE_TARGET_BYTES) {
    console.warn(`${fileName}: exceeds the ${MODEL_SIZE_TARGET_BYTES / 1_000_000} MB target.`);
  }
}
