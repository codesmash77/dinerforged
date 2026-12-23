import { useDecorativeVisibility } from '../../hooks/useDecorativeVisibility';
import './diner-atmosphere.css';

const sparks = [
  [91,204,2.3],[149,146,1.6],[212,221,2.8],[292,279,1.8],[378,101,2],
  [432,335,2.3],[522,57,1.9],[579,302,1.5],[649,159,2.4],[682,77,2.3],
  [768,237,2.2],[795,123,2.8],[883,285,1.4],[916,84,2.2],[999,216,1.7],
];

export function DinerAtmosphere() {
  const art=useDecorativeVisibility<HTMLDivElement>();
  return (
    <div className="df-atmosphere" ref={art} aria-hidden="true">
      <svg viewBox="0 0 1080 390" className="df-atmosphere-art" focusable="false" fill="none">
        <defs>
          <radialGradient id="df-domain-haze">
            <stop stopColor="var(--df-spark)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--df-spark)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="df-domain-ink" x1="12" y1="352" x2="1070" y2="50" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--df-ink)" stopOpacity="0"/>
            <stop offset=".27" stopColor="var(--df-ink)" stopOpacity=".16"/>
            <stop offset=".64" stopColor="var(--df-spark)" stopOpacity=".29"/>
            <stop offset=".91" stopColor="var(--df-ember)" stopOpacity=".26"/>
            <stop offset="1" stopColor="var(--df-ember)" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="df-domain-cut" x1="148" y1="351" x2="1030" y2="42" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--df-spark)" stopOpacity="0"/>
            <stop offset=".37" stopColor="var(--df-spark)" stopOpacity=".82"/>
            <stop offset=".66" stopColor="var(--df-ember)" stopOpacity=".8"/>
            <stop offset="1" stopColor="var(--df-spark)" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <ellipse cx="793" cy="168" rx="295" ry="184" fill="url(#df-domain-haze)" />
        <g className="df-domain-paper" stroke="var(--df-energy)" strokeOpacity=".48">
          <path d="M126 116l23-7 31 88-23 7zM168 87l19-8 32 80-19 7zM999 111l16 8-32 63-16-7z" />
          <path d="M137 135l13-4m-8 20 14-4m-6 21 12-4m14-52 11-4m-6 16 12-4m791-13 8 4m-18 7 12 5" strokeOpacity=".34"/>
        </g>
        <path d="M-31 349l102-28 82-36 31-7 69-34 28-6 146-55 79-21 108-48 79-22 68-30 65-10 228-88-58 40-108 56-41 9-68 31-83 24-91 45-62 14-77 36-124 32-31 16-113 32-137 40zM169 357l103-37 75-16 55-26 123-30 54-17 66-13 106-48 248-57-141 55-87 22-119 48-89 14-52 24-108 17-81 24z" fill="url(#df-domain-ink)" />
        <path d="M70 336C318 232 598 164 1021 39M137 353Q437 273 783 146L1024 92m-684 229 150-52 237-74" stroke="url(#df-domain-cut)" strokeWidth="1.35"/>
        <g className="df-domain-turn" stroke="var(--df-energy)" strokeLinecap="square">
          <circle cx="793" cy="166" r="137" strokeOpacity=".58"/>
          <circle cx="793" cy="166" r="153" strokeOpacity=".33" strokeDasharray="3 8"/>
          <circle cx="793" cy="166" r="106" strokeOpacity=".27"/>
          <path d="M793 36l90 93-90 144-90-144 90-93zM663 166l93-89 141 89-141 90-93-90z" strokeOpacity=".44"/>
          <path d="M793 16v35m-150 115h35m115 116v36m118-152h34m-246-103 20 20m143 166 21 21m22-207-21 21m-152 167-19 20" strokeOpacity=".7" strokeWidth="1.7"/>
          <path d="M793 121l39 45-39 45-39-45 39-45z" stroke="var(--df-ember)" strokeOpacity=".75" strokeWidth="1.35"/>
        </g>
        <g className="df-domain-embers" fill="var(--df-ember)">
          {sparks.map(([x,y,r],index)=><circle key={index} cx={x} cy={y} r={r} opacity={index % 3 === 0 ? '.84' : '.49'}/>)}
          <path d="m559 106 5 7-5 7-5-7zm326 119 5 8-5 8-5-8zm-414 6 3 5-3 5-3-5z" fill="var(--df-spark)"/>
        </g>
      </svg>
      <span className="df-domain-trace" />
    </div>
  );
}
