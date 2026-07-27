// ─── SVG visual bodies for each component type ───────────────────────────────

const s = (c: string) => ({ stroke: c, fill: "none", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

export const COMPONENT_SVG: Record<string, (color: string) => React.ReactNode> = {
  esp32: (c) => (
    <svg width="48" height="36" viewBox="0 0 48 36">
      <rect x="2" y="2" width="44" height="32" rx="3" fill={c+"33"} stroke={c} strokeWidth="1.5"/>
      <rect x="8" y="6" width="32" height="24" rx="2" fill={c+"22"} stroke={c} strokeWidth="1" strokeDasharray="2,2"/>
      <text x="24" y="21" textAnchor="middle" fill={c} fontSize="8" fontWeight="bold" fontFamily="monospace">ESP32</text>
      {[0,1,2,3,4].map(i=><circle key={i} cx={10+i*7} cy="28" r="1.5" fill={c} opacity="0.6"/>)}
    </svg>
  ),
  arduino: (c) => (
    <svg width="48" height="36" viewBox="0 0 48 36">
      <rect x="2" y="6" width="44" height="24" rx="2" fill={c+"33"} stroke={c} strokeWidth="1.5"/>
      <rect x="6" y="10" width="16" height="16" rx="8" fill="none" stroke={c} strokeWidth="1.5"/>
      <text x="24" y="21" textAnchor="middle" fill={c} fontSize="6" fontWeight="bold" fontFamily="monospace">UNO</text>
      <rect x="26" y="10" width="16" height="16" rx="2" fill={c+"22"} stroke={c} strokeWidth="1"/>
    </svg>
  ),
  servo: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="2" y="6" width="28" height="20" rx="3" fill={c+"33"} stroke={c} strokeWidth="1.5"/>
      <circle cx="16" cy="16" r="6" fill="none" stroke={c} strokeWidth="1.5"/>
      <circle cx="16" cy="16" r="2" fill={c}/>
      <line x1="16" y1="10" x2="16" y2="14" stroke={c} strokeWidth="1.5"/>
      <rect x="30" y="12" width="12" height="8" rx="2" fill={c+"44"} stroke={c} strokeWidth="1"/>
      <text x="36" y="18" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">PWM</text>
    </svg>
  ),
  dcmotor: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <circle cx="22" cy="16" r="12" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="22" cy="16" r="7" fill="none" stroke={c} strokeWidth="1" strokeDasharray="3,2"/>
      <line x1="22" y1="4" x2="22" y2="28" stroke={c} strokeWidth="1" opacity="0.4"/>
      <line x1="10" y1="16" x2="34" y2="16" stroke={c} strokeWidth="1" opacity="0.4"/>
      <rect x="8" y="13" width="4" height="6" rx="1" fill={c}/>
      <rect x="32" y="13" width="4" height="6" rx="1" fill={c}/>
    </svg>
  ),
  stepper: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="8" y="4" width="28" height="24" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="22" cy="16" r="8" fill="none" stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3].map(i=>{const a=i*90*Math.PI/180; return <line key={i} x1={22+8*Math.cos(a)} y1={16+8*Math.sin(a)} x2={22+11*Math.cos(a)} y2={16+11*Math.sin(a)} stroke={c} strokeWidth="2"/>})}
      <circle cx="22" cy="16" r="2" fill={c}/>
    </svg>
  ),
  nema17: (c) => (
    <svg width="44" height="44" viewBox="0 0 44 44">
      <rect x="2" y="2" width="40" height="40" rx="4" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="22" cy="22" r="10" fill="none" stroke={c} strokeWidth="1.5"/>
      <circle cx="22" cy="22" r="3" fill={c}/>
      <circle cx="8" cy="8" r="2" fill={c+"66"} stroke={c} strokeWidth="1"/>
      <circle cx="36" cy="8" r="2" fill={c+"66"} stroke={c} strokeWidth="1"/>
      <circle cx="8" cy="36" r="2" fill={c+"66"} stroke={c} strokeWidth="1"/>
      <circle cx="36" cy="36" r="2" fill={c+"66"} stroke={c} strokeWidth="1"/>
    </svg>
  ),
  l298n: (c) => (
    <svg width="48" height="36" viewBox="0 0 48 36">
      <rect x="2" y="2" width="44" height="32" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <rect x="10" y="8" width="28" height="20" rx="2" fill={c+"33"} stroke={c} strokeWidth="1"/>
      <text x="24" y="20" textAnchor="middle" fill={c} fontSize="7" fontWeight="bold" fontFamily="monospace">L298N</text>
      <text x="24" y="28" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">PONTE H</text>
    </svg>
  ),
  a4988: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="2" y="2" width="40" height="28" rx="2" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <text x="22" y="14" textAnchor="middle" fill={c} fontSize="7" fontWeight="bold" fontFamily="monospace">A4988</text>
      <text x="22" y="22" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">STEPPER DRV</text>
    </svg>
  ),
  bldc: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <circle cx="22" cy="16" r="13" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="22" cy="16" r="5" fill={c+"44"} stroke={c} strokeWidth="1.5"/>
      {[0,1,2].map(i=>{const a=i*120*Math.PI/180-Math.PI/2; return <path key={i} d={`M22,16 L${22+13*Math.cos(a)},${16+13*Math.sin(a)}`} stroke={c} strokeWidth="2.5" opacity="0.7"/>})}
    </svg>
  ),
  solenoid: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="6" y="10" width="32" height="12" rx="2" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3,4,5,6,7].map(i=><line key={i} x1={10+i*4} y1="10" x2={10+i*4} y2="22" stroke={c} strokeWidth="1" opacity="0.5"/>)}
      <rect x="18" y="6" width="8" height="20" rx="1" fill={c+"55"} stroke={c} strokeWidth="1"/>
    </svg>
  ),
  hx711: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="4" y="4" width="36" height="24" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <rect x="10" y="8" width="24" height="16" rx="2" fill={c+"33"} stroke={c} strokeWidth="1"/>
      <text x="22" y="18" textAnchor="middle" fill={c} fontSize="6" fontWeight="bold" fontFamily="monospace">HX711</text>
      <text x="22" y="26" textAnchor="middle" fill={c} fontSize="4" fontFamily="monospace">24-BIT ADC</text>
    </svg>
  ),
  dht22: (c) => (
    <svg width="36" height="40" viewBox="0 0 36 40">
      <rect x="2" y="2" width="32" height="30" rx="16" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <text x="18" y="16" textAnchor="middle" fill={c} fontSize="7" fontWeight="bold" fontFamily="monospace">DHT</text>
      <text x="18" y="24" textAnchor="middle" fill={c} fontSize="6" fontFamily="monospace">22</text>
      <line x1="8" y1="36" x2="8" y2="32" stroke={c} strokeWidth="2"/>
      <line x1="18" y1="36" x2="18" y2="32" stroke={c} strokeWidth="2"/>
      <line x1="28" y1="36" x2="28" y2="32" stroke={c} strokeWidth="2"/>
    </svg>
  ),
  ds18b20: (c) => (
    <svg width="32" height="44" viewBox="0 0 32 44">
      <rect x="4" y="4" width="24" height="28" rx="12" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <text x="16" y="20" textAnchor="middle" fill={c} fontSize="5" fontWeight="bold" fontFamily="monospace">DS18</text>
      <text x="16" y="27" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">B20</text>
      <line x1="8" y1="32" x2="8" y2="44" stroke={c} strokeWidth="2"/>
      <line x1="16" y1="32" x2="16" y2="44" stroke={c} strokeWidth="2"/>
      <line x1="24" y1="32" x2="24" y2="44" stroke={c} strokeWidth="2"/>
    </svg>
  ),
  hcsr04: (c) => (
    <svg width="48" height="28" viewBox="0 0 48 28">
      <rect x="2" y="4" width="44" height="20" rx="2" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="12" cy="14" r="6" fill="none" stroke={c} strokeWidth="1.5"/>
      <circle cx="12" cy="14" r="3" fill={c+"44"} stroke={c} strokeWidth="1"/>
      <circle cx="36" cy="14" r="6" fill="none" stroke={c} strokeWidth="1.5"/>
      <circle cx="36" cy="14" r="3" fill={c+"44"} stroke={c} strokeWidth="1"/>
      <text x="24" y="10" textAnchor="middle" fill={c} fontSize="4" fontFamily="monospace">HC-SR04</text>
    </svg>
  ),
  pir: (c) => (
    <svg width="36" height="36" viewBox="0 0 36 36">
      <rect x="2" y="2" width="32" height="32" rx="4" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="18" cy="18" r="10" fill={c+"33"} stroke={c} strokeWidth="1.5"/>
      <circle cx="18" cy="18" r="5" fill={c+"55"} stroke={c} strokeWidth="1"/>
      <text x="18" y="32" textAnchor="middle" fill={c} fontSize="4" fontFamily="monospace">PIR</text>
    </svg>
  ),
  mqgas: (c) => (
    <svg width="36" height="36" viewBox="0 0 36 36">
      <rect x="2" y="2" width="32" height="32" rx="4" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="18" cy="16" r="8" fill="none" stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3,4,5].map(i=>{const a=i*60*Math.PI/180; return <circle key={i} cx={18+8*Math.cos(a)} cy={16+8*Math.sin(a)} r="1.5" fill={c}/>})}
      <text x="18" y="30" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">MQ</text>
    </svg>
  ),
  encoder: (c) => (
    <svg width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="14" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3,4,5,6,7].map(i=>{const a=i*45*Math.PI/180; return <rect key={i} x={18+10*Math.cos(a)-1.5} y={18+10*Math.sin(a)-1.5} width="3" height="3" fill={c}/>})}
      <circle cx="18" cy="18" r="4" fill={c+"44"} stroke={c} strokeWidth="1"/>
    </svg>
  ),
  mpu6050: (c) => (
    <svg width="40" height="32" viewBox="0 0 40 32">
      <rect x="2" y="2" width="36" height="28" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <text x="20" y="13" textAnchor="middle" fill={c} fontSize="6" fontWeight="bold" fontFamily="monospace">MPU</text>
      <text x="20" y="21" textAnchor="middle" fill={c} fontSize="6" fontFamily="monospace">6050</text>
      <path d="M8,26 L10,22 L12,26" stroke={c} strokeWidth="1" fill="none"/>
      <path d="M16,26 L18,20 L20,26" stroke={c} strokeWidth="1" fill="none"/>
    </svg>
  ),
  irsensor: (c) => (
    <svg width="40" height="28" viewBox="0 0 40 28">
      <rect x="2" y="4" width="36" height="20" rx="2" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="12" cy="14" r="4" fill={c+"44"} stroke={c} strokeWidth="1.5"/>
      <circle cx="28" cy="14" r="4" fill={c+"44"} stroke={c} strokeWidth="1.5"/>
      {[1,2,3].map(i=><line key={i} x1={14+i*3} y1={14-i} x2={26-i*3} y2={14-i} stroke={c} strokeWidth="0.8" opacity="0.6"/>)}
    </svg>
  ),
  relay: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="2" y="2" width="40" height="28" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <rect x="8" y="8" width="14" height="16" rx="2" fill="none" stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3].map(i=><line key={i} x1="10" y1={11+i*3} x2="20" y2={11+i*3} stroke={c} strokeWidth="0.8" opacity="0.6"/>)}
      <line x1="28" y1="8" x2="28" y2="24" stroke={c} strokeWidth="1.5"/>
      <line x1="28" y1="16" x2="38" y2="12" stroke={c} strokeWidth="2"/>
      <circle cx="38" cy="12" r="2" fill="none" stroke={c} strokeWidth="1.5"/>
      <circle cx="38" cy="22" r="2" fill="none" stroke={c} strokeWidth="1.5"/>
    </svg>
  ),
  resistor: (c) => (
    <svg width="48" height="20" viewBox="0 0 48 20">
      <line x1="2" y1="10" x2="12" y2="10" stroke={c} strokeWidth="1.5"/>
      <rect x="12" y="5" width="24" height="10" rx="2" fill={c+"33"} stroke={c} strokeWidth="1.5"/>
      {[0,1,2,3].map(i=><line key={i} x1={16+i*5} y1="5" x2={16+i*5} y2="15" stroke={c} strokeWidth="1.5" opacity="0.7"/>)}
      <line x1="36" y1="10" x2="46" y2="10" stroke={c} strokeWidth="1.5"/>
    </svg>
  ),
  led: (c) => (
    <svg width="36" height="28" viewBox="0 0 36 28">
      <line x1="2" y1="14" x2="10" y2="14" stroke={c} strokeWidth="1.5"/>
      <polygon points="10,6 10,22 26,14" fill={c+"55"} stroke={c} strokeWidth="1.5"/>
      <line x1="26" y1="6" x2="26" y2="22" stroke={c} strokeWidth="2"/>
      <line x1="26" y1="14" x2="34" y2="14" stroke={c} strokeWidth="1.5"/>
      <line x1="28" y1="4" x2="32" y2="0" stroke={c} strokeWidth="1" opacity="0.7"/>
      <line x1="32" y1="6" x2="36" y2="2" stroke={c} strokeWidth="1" opacity="0.7"/>
    </svg>
  ),
  capacitor: (c) => (
    <svg width="24" height="36" viewBox="0 0 24 36">
      <line x1="12" y1="2" x2="12" y2="14" stroke={c} strokeWidth="1.5"/>
      <line x1="4" y1="14" x2="20" y2="14" stroke={c} strokeWidth="2.5"/>
      <line x1="4" y1="18" x2="20" y2="18" stroke={c} strokeWidth="2.5"/>
      <line x1="12" y1="18" x2="12" y2="34" stroke={c} strokeWidth="1.5"/>
      <text x="12" y="13" textAnchor="middle" fill={c} fontSize="7" fontWeight="bold">+</text>
    </svg>
  ),
  pot: (c) => (
    <svg width="36" height="36" viewBox="0 0 36 36">
      <rect x="4" y="4" width="28" height="28" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <circle cx="18" cy="18" r="8" fill="none" stroke={c} strokeWidth="1.5"/>
      <line x1="18" y1="10" x2="18" y2="15" stroke={c} strokeWidth="2"/>
      <circle cx="18" cy="18" r="2" fill={c}/>
    </svg>
  ),
  protoboard: (c) => (
    <svg width="80" height="52" viewBox="0 0 80 52">
      <rect x="2" y="2" width="76" height="48" rx="3" fill="#1a4a1a" stroke={c} strokeWidth="1.5"/>
      <rect x="2" y="6" width="76" height="8" rx="0" fill="#dc262633" stroke="#dc2626" strokeWidth="1"/>
      <rect x="2" y="38" width="76" height="8" rx="0" fill="#dc262633" stroke="#dc2626" strokeWidth="1"/>
      {Array.from({length:10}).map((_,i)=>Array.from({length:5}).map((_,j)=>(
        <circle key={`${i}-${j}`} cx={8+i*7} cy={18+j*4} r="1.5" fill="#0f0" opacity="0.5"/>
      )))}
      {Array.from({length:10}).map((_,i)=>Array.from({length:5}).map((_,j)=>(
        <circle key={`r-${i}-${j}`} cx={43+i*3.5} cy={18+j*4} r="1.5" fill="#0f0" opacity="0.5"/>
      )))}
    </svg>
  ),
  jumper: (c) => (
    <svg width="48" height="16" viewBox="0 0 48 16">
      <line x1="2" y1="8" x2="46" y2="8" stroke={c} strokeWidth="2"/>
      <circle cx="6" cy="8" r="4" fill={c+"44"} stroke={c} strokeWidth="1.5"/>
      <circle cx="42" cy="8" r="4" fill={c+"44"} stroke={c} strokeWidth="1.5"/>
    </svg>
  ),
  header: (c) => (
    <svg width="28" height="36" viewBox="0 0 28 36">
      <rect x="2" y="2" width="24" height="32" rx="2" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      {[0,1,2].map(i=>[0,1].map(j=>(
        <rect key={`${i}-${j}`} x={6+j*10} y={6+i*10} width="6" height="6" rx="1" fill={c+"55"} stroke={c} strokeWidth="1"/>
      )))}
    </svg>
  ),
  powersupply: (c) => (
    <svg width="44" height="36" viewBox="0 0 44 36">
      <rect x="2" y="2" width="40" height="32" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <path d="M14,10 L14,26 M14,18 L22,14 L22,22 L30,18" stroke={c} strokeWidth="2" fill="none" strokeLinecap="round"/>
      <text x="34" y="20" textAnchor="middle" fill={c} fontSize="6" fontFamily="monospace">PWR</text>
    </svg>
  ),
  max485: (c) => (
    <svg width="44" height="32" viewBox="0 0 44 32">
      <rect x="2" y="2" width="40" height="28" rx="3" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <text x="22" y="14" textAnchor="middle" fill={c} fontSize="7" fontWeight="bold" fontFamily="monospace">MAX485</text>
      <text x="22" y="22" textAnchor="middle" fill={c} fontSize="5" fontFamily="monospace">RS-485</text>
      <path d="M6,26 L10,22 L14,26" stroke={c} strokeWidth="1.5" fill="none"/>
      <path d="M30,26 L34,22 L38,26" stroke={c} strokeWidth="1.5" fill="none"/>
    </svg>
  ),
  bluetooth: (c) => (
    <svg width="32" height="40" viewBox="0 0 32 40">
      <rect x="2" y="2" width="28" height="36" rx="4" fill={c+"22"} stroke={c} strokeWidth="1.5"/>
      <path d="M16,10 L24,16 L16,22 L16,10 M16,22 L24,28 L16,34" stroke={c} strokeWidth="2" fill="none" strokeLinecap="round"/>
    </svg>
  ),
};

export default COMPONENT_SVG;
