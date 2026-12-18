import type { HouseModel } from "../lib/house";

const roomColors = { bed: "#e8d7c4", living: "#f7e6d0", service: "#d9c4ad", hall: "#f8f1e7" };

export function FloorPlan({ model }: { model: HouseModel }) {
  const { floors, width, depth } = model;
  return <div className="plan-grid" data-floors={floors.length}>
    {floors.map((floor) => <figure key={floor.name} className="plan">
      <figcaption>{floor.name}</figcaption>
      <svg role="img" aria-label={`${floor.name} conceptual plan`} viewBox={`-.55 -.55 ${width + 1.1} ${depth + 1.1}`}>
        {floor.rooms.map((room) => <g key={room.name} data-room={room.name}>
          <rect x={room.x} y={room.z} width={room.width} height={room.depth}
            fill={roomColors[room.kind]} stroke="#725747" strokeWidth=".065" />
          <text x={room.x + room.width / 2} y={room.z + room.depth / 2} textAnchor="middle"
            dominantBaseline="central" fontSize=".37" fill="#382b24">{room.name}</text>
        </g>)}
        <rect width={width} height={depth} fill="none" stroke="#483729" strokeWidth=".14" />
      </svg>
    </figure>)}
  </div>;
}
