const fs = require('fs');
let c = fs.readFileSync('src/pages/HardwareTest.tsx', 'utf8');
c = c.replace(/if \(id === ctrl\.id\) \{/g, 'if (id === ctrl.id || id === "GLOBAL" || !id) {');
c = c.replace(/target: "ESP_MASTER", req_id: `blink-\$\{Date\.now\(\)\}`/g, 'target: ctrl.id === "ESP1" ? "ESP_MASTER" : ctrl.id, req_id: `blink-${Date.now()}`');
fs.writeFileSync('src/pages/HardwareTest.tsx', c);
