const dgram = require('dgram');
const client = dgram.createSocket('udp4');
client.on('message', (msg, rinfo) => {
  console.log('Got response from:', rinfo.address, msg.toString());
  process.exit(0);
});
client.bind(0, () => {
  client.setBroadcast(true);
  const message = Buffer.from('{"cmd":"PING","target":"ESP2","req_id":"FIND-ESP2"}');
  client.send(message, 0, message.length, 8888, '255.255.255.255', (err) => {
    if (err) console.error(err);
    console.log('Broadcast sent.');
  });
  for (let i = 1; i < 255; i++) {
    client.send(message, 0, message.length, 8888, '192.168.2.' + i);
    client.send(message, 0, message.length, 8888, '192.168.1.' + i);
    client.send(message, 0, message.length, 8888, '192.168.0.' + i);
  }
});
setTimeout(() => {
  console.log('Timeout. No ESP Junior found on UDP port 8888.');
  process.exit(1);
}, 3000);
