
const { ApiError } = require('../Utils/apiError');

function buildSeatLayout(bus) {
  const seaterSeats = Number(bus.busSittingSeat) || 0;
  const sleeperSeats = Number(bus.busSleeperSeat) || 0;
  const total = Number(bus.busTotalSeat) || seaterSeats + sleeperSeats;
  const fallback = bus.busType === 'Seater' ? 'Seater' : bus.busType === 'Sleeper' ? 'Sleeper' : null;
  const type = seaterSeats && sleeperSeats ? 'Hybrid' : seaterSeats ? 'Seater' : sleeperSeats ? 'Sleeper' : fallback;

  if (!type || total < 1) {
    throw new ApiError(422, 'BUS_LAYOUT_INVALID',
      'Bus needs busTotalSeat and busSleeperSeat / busSittingSeat counts to build a seat layout');
  }

  const seats = [];
  const slotOf = new Map();   // seatNumber -> slot (0 = single side, 1/2 = double side)

  const addSeater = (seatNumber, deck, row) =>
    seats.push({ seatNumber, seatType: 'SEATER', deck, row, position: null, adjacentSeats: [] });

  const berth = (deck, index, row, slot) => {
    const seatNumber = `${deck === 'UPPER' ? 'U' : 'L'}${index + 1}`;
    seats.push({ seatNumber, seatType: 'SLEEPER', deck, row, position: slot === 0 ? 'SINGLE' : 'DOUBLE', adjacentSeats: [] });
    slotOf.set(seatNumber, slot);
  };

  if (type === 'Seater') {
    const rows = Math.ceil(total / 5);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 5; c++) {
        if (r * 5 + c >= total) continue;
        addSeater(`${String.fromCharCode(65 + c)}${r + 1}`, 'LOWER', r + 1);
      }
    }
  } else if (type === 'Sleeper') {
    const totalRows = Math.ceil(total / 3);
    const lowerRows = Math.ceil(totalRows / 2);
    const upperRows = totalRows - lowerRows;
    let n = 0;
    [['LOWER', lowerRows], ['UPPER', upperRows]].forEach(([deck, rows]) => {
      for (let r = 0; r < rows; r++) {
        for (let slot = 0; slot < 3; slot++, n++) {
          if (n < total) berth(deck, n, r + 1, slot);
        }
      }
    });
  } else {
    // Hybrid
    const seatRows = Math.ceil(seaterSeats / 2);
    let lowerRows = Math.max(seatRows, 1);
    while (total - (3 * lowerRows - (seaterSeats % 2)) > 3 * lowerRows) lowerRows++;

    let n = 0;
    for (let r = 0; r < lowerRows; r++) {
      if (n < total) berth('LOWER', n++, r + 1, 0);
      for (let c = 0; c < 2; c++) {
        if (n >= total) break;
        if (r < seatRows) {
          if (r * 2 + c >= seaterSeats) continue;
          addSeater(`L${n + 1}`, 'LOWER', r + 1);
          n++;
        } else {
          berth('LOWER', n++, r + 1, c + 1);
        }
      }
    }
    const upperCount = Math.max(total - n, 0);
    let pairBerths = upperCount - Math.min(upperCount, lowerRows);
    for (let r = 0; r < lowerRows; r++) {
      if (n < total) berth('UPPER', n++, r + 1, 0);
      for (let slot = 1; slot <= 2 && pairBerths > 0; slot++, pairBerths--) {
        berth('UPPER', n++, r + 1, slot);
      }
    }
    // const upperRows = Math.ceil(Math.max(total - n, 0) / 3);
    // for (let r = 0; r < upperRows; r++) {
    //   for (let slot = 0; slot < 3; slot++) {
    //     if (n < total) berth('UPPER', n++, r + 1, slot);
    //   }
    // }
  }

  // adjacency: the two double-side berths of the same deck + row
  const rows = new Map();
  for (const s of seats) {
    if (s.seatType !== 'SLEEPER') continue;
    const key = `${s.deck}:${s.row}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(s);
  }
  for (const list of rows.values()) {
    const a = list.find((s) => slotOf.get(s.seatNumber) === 1);
    const b = list.find((s) => slotOf.get(s.seatNumber) === 2);
    if (a && b) {
      a.adjacentSeats.push(b.seatNumber);
      b.adjacentSeats.push(a.seatNumber);
    }
  }
  return seats;
}

module.exports = { buildSeatLayout };