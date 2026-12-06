(() => {
  "use strict";

  const EPSILON = 1e-8;

  function rectanglesOverlap(first, second) {
    return first.x < second.x + second.width &&
      first.x + first.width > second.x &&
      first.y < second.y + second.height &&
      first.y + first.height > second.y;
  }

  function rectangleDistance(first, second) {
    const dx = Math.max(second.x - (first.x + first.width), first.x - (second.x + second.width), 0);
    const dy = Math.max(second.y - (first.y + first.height), first.y - (second.y + second.height), 0);
    return Math.hypot(dx, dy);
  }

  function rotatedRectangleBounds(position, size, rotation) {
    const radians = rotation * Math.PI / 180;
    const halfWidth = size.width / 2;
    const halfHeight = size.height / 2;
    const extentX = Math.abs(Math.cos(radians)) * halfWidth + Math.abs(Math.sin(radians)) * halfHeight;
    const extentY = Math.abs(Math.sin(radians)) * halfWidth + Math.abs(Math.cos(radians)) * halfHeight;
    return {
      x: position.x - extentX,
      y: position.y - extentY,
      width: extentX * 2,
      height: extentY * 2
    };
  }

  function pointInRotatedRectangle(point, position, size, rotation, padding = 0) {
    const radians = -rotation * Math.PI / 180;
    const dx = point.x - position.x;
    const dy = point.y - position.y;
    const localX = dx * Math.cos(radians) - dy * Math.sin(radians);
    const localY = dx * Math.sin(radians) + dy * Math.cos(radians);
    return Math.abs(localX) <= size.width / 2 + padding &&
      Math.abs(localY) <= size.height / 2 + padding;
  }

  function rayRectangleDistance(origin, direction, rectangle) {
    let entry = -Infinity;
    let exit = Infinity;
    const axes = [
      { position: origin.x, direction: direction.x, min: rectangle.x, max: rectangle.x + rectangle.width },
      { position: origin.y, direction: direction.y, min: rectangle.y, max: rectangle.y + rectangle.height }
    ];

    for (const axis of axes) {
      if (Math.abs(axis.direction) < EPSILON) {
        if (axis.position < axis.min || axis.position > axis.max) return Infinity;
        continue;
      }

      let near = (axis.min - axis.position) / axis.direction;
      let far = (axis.max - axis.position) / axis.direction;
      if (near > far) [near, far] = [far, near];
      entry = Math.max(entry, near);
      exit = Math.min(exit, far);
      if (entry > exit) return Infinity;
    }

    if (exit <= EPSILON) return Infinity;
    if (entry >= -EPSILON) return Math.max(0, entry);
    return exit > EPSILON ? 0 : Infinity;
  }

  function crossProduct(first, second) {
    return first.x * second.y - first.y * second.x;
  }

  function raySegmentIntersection(origin, direction, start, end, maxDistance = Infinity) {
    const segment = { x: end.x - start.x, y: end.y - start.y };
    const offset = { x: start.x - origin.x, y: start.y - origin.y };
    const denominator = crossProduct(direction, segment);
    if (Math.abs(denominator) < EPSILON) return null;

    const distance = crossProduct(offset, segment) / denominator;
    const segmentPosition = crossProduct(offset, direction) / denominator;
    if (distance <= EPSILON || distance > maxDistance + EPSILON ||
      segmentPosition < -EPSILON || segmentPosition > 1 + EPSILON) {
      return null;
    }
    return {
      distance,
      point: {
        x: origin.x + direction.x * distance,
        y: origin.y + direction.y * distance
      }
    };
  }

  function rayMirrorIntersection(origin, direction, mirror, maxDistance) {
    const radians = mirror.rotation * Math.PI / 180;
    const halfLength = mirror.size.width / 2;
    const tangent = { x: Math.cos(radians), y: Math.sin(radians) };
    const start = {
      x: mirror.position.x - tangent.x * halfLength,
      y: mirror.position.y - tangent.y * halfLength
    };
    const end = {
      x: mirror.position.x + tangent.x * halfLength,
      y: mirror.position.y + tangent.y * halfLength
    };
    return raySegmentIntersection(origin, direction, start, end, maxDistance);
  }

  function reflectDirection(direction, rotation) {
    const radians = rotation * Math.PI / 180;
    const normal = { x: -Math.sin(radians), y: Math.cos(radians) };
    const projection = direction.x * normal.x + direction.y * normal.y;
    const reflected = {
      x: direction.x - 2 * projection * normal.x,
      y: direction.y - 2 * projection * normal.y
    };
    const magnitude = Math.hypot(reflected.x, reflected.y);
    if (magnitude < EPSILON) throw new RangeError("Cannot reflect a zero-length direction");
    return { x: reflected.x / magnitude, y: reflected.y / magnitude };
  }

  function segmentIntersectsRectangle(segment, rectangle, thickness = 0) {
    const expanded = {
      x: rectangle.x - thickness / 2,
      y: rectangle.y - thickness / 2,
      width: rectangle.width + thickness,
      height: rectangle.height + thickness
    };
    const deltaX = segment.end.x - segment.start.x;
    const deltaY = segment.end.y - segment.start.y;
    let entry = 0;
    let exit = 1;
    const axes = [
      { position: segment.start.x, delta: deltaX, min: expanded.x, max: expanded.x + expanded.width },
      { position: segment.start.y, delta: deltaY, min: expanded.y, max: expanded.y + expanded.height }
    ];

    for (const axis of axes) {
      if (Math.abs(axis.delta) < EPSILON) {
        if (axis.position < axis.min || axis.position > axis.max) return false;
        continue;
      }

      let near = (axis.min - axis.position) / axis.delta;
      let far = (axis.max - axis.position) / axis.delta;
      if (near > far) [near, far] = [far, near];
      entry = Math.max(entry, near);
      exit = Math.min(exit, far);
      if (entry > exit) return false;
    }
    return exit >= 0 && entry <= 1;
  }

  window.FoundryCollision = Object.freeze({
    rectanglesOverlap,
    rectangleDistance,
    rotatedRectangleBounds,
    pointInRotatedRectangle,
    rayRectangleDistance,
    raySegmentIntersection,
    rayMirrorIntersection,
    reflectDirection,
    segmentIntersectsRectangle
  });
})();
