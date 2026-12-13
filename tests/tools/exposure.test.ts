import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_CAMERA,
  ambientStops,
  compensate,
  estimatedPower,
  formatValue,
  parseDirectValue,
  totalNdStops,
} from '../../lib/exposure/exposure';

const camera = DEFAULT_CAMERA;
const baseAmbient = ambientStops(camera, 0);
const unlocked = { iso: false, shutter: false, aperture: false, nd: false };
const nd2 = { id: 1, name: 'ND2', stops: 1 };
const nd1024 = { id: 2, name: 'ND1024', stops: 10 };

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} should be ${expected}`);
}

test('doubling ISO adds one stop', () => {
  close(ambientStops({ ...camera, iso: 200 }, 0) - baseAmbient, 1);
});

test('doubling shutter time adds one stop', () => {
  close(ambientStops({ ...camera, shutter: camera.shutter * 2 }, 0) - baseAmbient, 1);
});

test('doubling the f-number subtracts two stops', () => {
  close(ambientStops({ ...camera, aperture: 11.2 }, 0) - baseAmbient, -2);
});

test('stacked ND filters add their light loss in stops', () => {
  close(ambientStops(camera, totalNdStops([nd2, nd1024])) - baseAmbient, -11);
});

test('flash power depends on ISO and ND but is independent of shutter time', () => {
  const power = estimatedPower(camera, 0, 56, 2).power;
  close(power, -2 * Math.log2(5));
  close(estimatedPower({ ...camera, shutter: 30 }, 0, 56, 2).power, power);
  close(estimatedPower({ ...camera, iso: 200 }, 0, 56, 2).power, power - 1);
  close(estimatedPower(camera, 1, 56, 2).power, power + 1);
});

test('flash estimate reports the signed shortfall at both power limits', () => {
  assert.deepEqual(estimatedPower(camera, 0, 28, 10), { power: 0, residual: 2 });
  const minimum = estimatedPower(camera, 0, 56, 0.25);
  assert.equal(minimum.power, -9);
  close(minimum.residual, 2 * Math.log2(1 / 40) + 9);
});

test('compensation can reach long exposures for ND and ISO changes', () => {
  const withNd = compensate({
    camera, nds: [nd1024], locks: unlocked, baseAmbient, target: 0, exclude: 'nd',
  });
  close(withNd.camera.shutter, 8.192);
  close(withNd.residual, 0);

  const long = { ...camera, shutter: 30 };
  const withIso = compensate({
    camera: { ...long, iso: 200 }, nds: [], locks: unlocked,
    baseAmbient: ambientStops(long, 0), target: 0, exclude: 'iso',
  });
  close(withIso.camera.shutter, 15);
});

test('compensation continues after shutter saturates and reports what remains with locks', () => {
  const input = { camera, nds: [], baseAmbient, target: 15 };
  const compensated = compensate({ ...input, locks: unlocked });
  assert.ok(compensated.camera.shutter > 1 && compensated.camera.shutter <= 30);
  assert.ok(compensated.camera.aperture < camera.aperture);
  assert.ok(Math.abs(compensated.residual) < 0.00001);

  const locked = compensate({
    ...input, locks: { ...unlocked, iso: true, aperture: true },
  });
  assert.deepEqual(locked.camera, { ...camera, shutter: 30 });
  assert.deepEqual(locked.limits, [{ key: 'shutter', bound: 'max' }]);
  close(locked.residual, 15 - Math.log2(30 / camera.shutter));
});

test('non-preset shutter labels preserve seconds and fractional denominators', () => {
  assert.equal(formatValue('shutter', 0.7), '0.7s');
  assert.equal(formatValue('shutter', 1 / 2.8), '1/2.8');
  assert.equal(formatValue('shutter', 8.192), '8.192s');
});

test('camera input ignores malformed units and unrepresentably small ISO', () => {
  assert.equal(parseDirectValue('shutter', '1s2'), null);
  assert.equal(parseDirectValue('shutter', '1/1s25'), null);
  assert.equal(parseDirectValue('iso', '1e-323'), null);
  assert.equal(parseDirectValue('shutter', '1/125秒'), 1 / 125);
});
