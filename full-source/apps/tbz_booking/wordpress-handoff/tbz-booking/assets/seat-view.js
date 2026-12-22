(() => {
  'use strict';

  function drawSeatView(canvas, layout, seat) {
    const context = canvas.getContext('2d');
    if (!context) return false;

    const width = canvas.width;
    const height = canvas.height;
    const columns = layout.groups.flat();
    const rowIndex = layout.rows.findIndex((row) => seat.startsWith(row));
    const columnIndex = columns.indexOf(Number(seat.slice(layout.rows[rowIndex].length)));
    const aisle = layout.groups[0].length;
    const seatX = (column) => (column - (columns.length - 1) / 2) * 0.91 + (column < aisle ? -0.30 : 0.30);
    const rowDepth = (row) => 8.2 + row * 2.5;
    const rowHeight = (row) => row * 0.34;
    const camera = { x: seatX(columnIndex), y: rowHeight(rowIndex) + 1.56, z: rowDepth(rowIndex) };
    const horizon = height * 0.53;
    const focal = width * 0.70;

    function project([x, y, z]) {
      const factor = focal / (camera.z - z);
      return [width / 2 + (x - camera.x) * factor, horizon - (y - camera.y) * factor];
    }

    function polygon(points, fill, stroke) {
      const [start, ...rest] = points.map(project);
      context.beginPath();
      context.moveTo(...start);
      for (const point of rest) context.lineTo(...point);
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      if (stroke) {
        context.strokeStyle = stroke;
        context.lineWidth = 1;
        context.stroke();
      }
    }

    function gradient(y1, y2, colors) {
      const fill = context.createLinearGradient(0, y1, 0, y2);
      colors.forEach(([position, color]) => fill.addColorStop(position, color));
      return fill;
    }

    context.fillStyle = '#080b12';
    context.fillRect(0, 0, width, height);

    const rear = camera.z - 0.85;
    const side = 6.8;
    const ceiling = 6.2;
    const rearFloor = rowHeight(rowIndex) - 0.15;
    const frontFloor = -0.2;
    const backWall = gradient(0, height, [[0, '#141827'], [0.72, '#22283b'], [1, '#10111a']]);
    polygon([[-side, ceiling, 0], [side, ceiling, 0], [side, frontFloor, 0], [-side, frontFloor, 0]], backWall);
    polygon([[-side, ceiling, 0], [side, ceiling, 0], [side, ceiling, rear], [-side, ceiling, rear]], '#101420', '#303448');
    polygon([[-side, ceiling, 0], [-side, ceiling, rear], [-side, rearFloor, rear], [-side, frontFloor, 0]], '#1c2030');
    polygon([[side, ceiling, 0], [side, ceiling, rear], [side, rearFloor, rear], [side, frontFloor, 0]], '#1b2030');
    polygon([[-side, frontFloor, 0], [side, frontFloor, 0], [side, rearFloor, rear], [-side, rearFloor, rear]], '#141724');

    for (const direction of [-1, 1]) {
      for (const panel of [1, 3.4, 5.8, 8.2, 10.6, 13, 15.4]) {
        if (panel + 1.5 >= rear) break;
        const x = direction * (side - 0.015);
        polygon([[x, 4.65, panel], [x, 4.65, panel + 1.5], [x, 1.0, panel + 1.5], [x, 1.0, panel]], '#232a3d', '#313b51');
        const [lightX, lightY] = project([x, 2.05, panel + 0.75]);
        const scale = focal / (camera.z - panel - 0.75);
        const glow = context.createRadialGradient(lightX, lightY, 0, lightX, lightY, scale * 0.34);
        glow.addColorStop(0, '#f9bd69b0');
        glow.addColorStop(1, '#f9bd6900');
        context.fillStyle = glow;
        context.fillRect(lightX - scale * 0.34, lightY - scale * 0.34, scale * 0.68, scale * 0.68);
      }
    }

    const [screenLeft, screenTop] = project([-4.35, 5.1, 0.23]);
    const [screenRight, screenBottom] = project([4.35, 1.4, 0.23]);
    context.save();
    context.shadowColor = '#b1caff';
    context.shadowBlur = 32;
    context.fillStyle = '#c0d2ed';
    context.fillRect(screenLeft, screenTop, screenRight - screenLeft, screenBottom - screenTop);
    context.restore();
    context.fillStyle = gradient(screenTop, screenBottom, [[0, '#e2eeff'], [0.58, '#9cb7d7'], [1, '#526d96']]);
    context.fillRect(screenLeft + 3, screenTop + 3, screenRight - screenLeft - 6, screenBottom - screenTop - 6);
    context.fillStyle = '#1e304b';
    context.textAlign = 'center';
    context.font = `700 ${Math.max(12, (screenRight - screenLeft) * 0.048)}px system-ui, sans-serif`;
    context.fillText('SCREEN', (screenLeft + screenRight) / 2, (screenTop + screenBottom) / 2 + 5);

    for (let row = 0; row < rowIndex; row += 1) {
      const z = rowDepth(row);
      const y = rowHeight(row);
      columns.forEach((column, index) => {
        if (layout.wheelchair.includes(layout.rows[row] + column)) return;
        const x = seatX(index);
        const seatBack = [[x - 0.35, y + 0.91, z], [x - 0.29, y + 1.19, z], [x + 0.29, y + 1.19, z], [x + 0.35, y + 0.91, z], [x + 0.31, y + 0.36, z], [x - 0.31, y + 0.36, z]];
        const top = project(seatBack[1])[1];
        const bottom = project(seatBack[4])[1];
        polygon(seatBack, gradient(top, bottom, [[0, '#7c4057'], [0.55, '#4f2338'], [1, '#281729']]), '#9a65715c');
        polygon([[x - 0.41, y + 0.60, z], [x - 0.31, y + 0.60, z], [x - 0.31, y + 0.49, z], [x - 0.41, y + 0.49, z]], '#854b63');
        polygon([[x + 0.31, y + 0.60, z], [x + 0.41, y + 0.60, z], [x + 0.41, y + 0.49, z], [x + 0.31, y + 0.49, z]], '#854b63');
      });
      const [lightX, lightY] = project([0, y + 0.05, z]);
      context.fillStyle = '#c48763';
      context.fillRect(lightX - 3, lightY, 6, 2);
    }

    const vignette = context.createRadialGradient(width / 2, height * 0.40, height * 0.17, width / 2, height * 0.53, width * 0.57);
    vignette.addColorStop(0, '#06081100');
    vignette.addColorStop(1, '#060811d9');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
    return true;
  }

  window.tbzDrawSeatView = drawSeatView;
})();
