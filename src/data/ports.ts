import type { DataFile } from '@/lib/data'
import type { PortEntry } from '@/lib/network/ports'

/**
 * Well-known and common service ports. Draft: not yet checked by a reviewer.
 * Entries with common: true are widely used defaults, not registrations, so the IANA name may differ or be absent.
 * This list says what a port is usually used for. It says nothing about whether a port is open on any machine.
 */
const P = (port: number, proto: PortEntry['proto'], service: string, en: string, id: string, common?: boolean): PortEntry =>
  common ? { port, proto, service, en, id, common } : { port, proto, service, en, id }

export const data: DataFile<{ ports: PortEntry[] }> = {
  id: 'network/ports',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    {
      title: 'IANA Service Name and Transport Protocol Port Number Registry',
      url: 'https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml',
      note: 'Entries marked common are widely used defaults; check the registry before relying on the name.',
    },
  ],
  values: {
    ports: [
      P(20, 'tcp', 'ftp-data', 'FTP data transfer', 'Transfer data FTP'),
      P(21, 'tcp', 'ftp', 'FTP control: commands and login', 'Kontrol FTP: perintah dan login'),
      P(22, 'tcp', 'ssh', 'Secure shell: remote login, scp and SFTP', 'Login jarak jauh aman: scp dan SFTP'),
      P(23, 'tcp', 'telnet', 'Remote terminal without encryption; use SSH instead', 'Terminal jarak jauh tanpa enkripsi; pakai SSH'),
      P(25, 'tcp', 'smtp', 'Mail transfer between servers', 'Pengiriman surat antar-server'),
      P(53, 'tcp/udp', 'domain', 'DNS lookups (UDP for queries, TCP for large replies and zone transfers)', 'Pencarian DNS (UDP untuk kueri, TCP untuk jawaban besar dan transfer zona)'),
      P(67, 'udp', 'bootps', 'DHCP server', 'Server DHCP'),
      P(68, 'udp', 'bootpc', 'DHCP client', 'Klien DHCP'),
      P(69, 'udp', 'tftp', 'Trivial FTP, used for network boot and firmware', 'TFTP sederhana, untuk boot jaringan dan firmware'),
      P(80, 'tcp', 'http', 'Web traffic without encryption', 'Lalu lintas web tanpa enkripsi'),
      P(110, 'tcp', 'pop3', 'Mail download, older protocol', 'Unduh surat, protokol lama'),
      P(123, 'udp', 'ntp', 'Network time synchronisation', 'Sinkronisasi waktu jaringan'),
      P(135, 'tcp', 'msrpc', 'Microsoft RPC endpoint mapper', 'Pemetaan endpoint Microsoft RPC'),
      P(137, 'udp', 'netbios-ns', 'NetBIOS name service', 'Layanan nama NetBIOS'),
      P(139, 'tcp', 'netbios-ssn', 'NetBIOS session, older file sharing', 'Sesi NetBIOS, berbagi file lama'),
      P(143, 'tcp', 'imap', 'Mail access on the server, without encryption', 'Akses surat di server, tanpa enkripsi'),
      P(161, 'udp', 'snmp', 'Device monitoring queries', 'Kueri pemantauan perangkat'),
      P(162, 'udp', 'snmptrap', 'SNMP traps: alerts sent by devices', 'Trap SNMP: peringatan dari perangkat'),
      P(179, 'tcp', 'bgp', 'Border Gateway Protocol between routers', 'Protokol BGP antar-router'),
      P(389, 'tcp', 'ldap', 'Directory lookups', 'Pencarian direktori'),
      P(443, 'tcp', 'https', 'Web traffic with TLS encryption', 'Lalu lintas web terenkripsi TLS'),
      P(445, 'tcp', 'microsoft-ds', 'SMB file and printer sharing', 'Berbagi file dan printer SMB'),
      P(465, 'tcp', 'submissions', 'Mail submission over implicit TLS', 'Pengiriman surat dengan TLS langsung'),
      P(500, 'udp', 'isakmp', 'IPsec key exchange (IKE)', 'Pertukaran kunci IPsec (IKE)'),
      P(514, 'udp', 'syslog', 'System log messages', 'Pesan log sistem'),
      P(587, 'tcp', 'submission', 'Mail submission from clients, with STARTTLS', 'Pengiriman surat dari klien, dengan STARTTLS'),
      P(636, 'tcp', 'ldaps', 'Directory lookups over TLS', 'Pencarian direktori lewat TLS'),
      P(853, 'tcp', 'domain-s', 'DNS over TLS', 'DNS lewat TLS'),
      P(873, 'tcp', 'rsync', 'rsync daemon', 'Daemon rsync'),
      P(993, 'tcp', 'imaps', 'Mail access, encrypted', 'Akses surat terenkripsi'),
      P(995, 'tcp', 'pop3s', 'Mail download, encrypted', 'Unduh surat terenkripsi'),
      P(1080, 'tcp', 'socks', 'SOCKS proxy', 'Proxy SOCKS'),
      P(1194, 'udp', 'openvpn', 'OpenVPN default port', 'Port default OpenVPN'),
      P(1433, 'tcp', 'ms-sql-s', 'Microsoft SQL Server default', 'Default Microsoft SQL Server'),
      P(1521, 'tcp', 'oracle', 'Oracle database listener', 'Listener database Oracle', true),
      P(1883, 'tcp', 'mqtt', 'MQTT message broker for devices, without encryption', 'Broker pesan MQTT untuk perangkat, tanpa enkripsi', true),
      P(2049, 'tcp/udp', 'nfs', 'NFS network file sharing', 'Berbagi file NFS'),
      P(3000, 'tcp', 'dev-server', 'Common default for local web development servers', 'Default umum untuk server web pengembangan lokal', true),
      P(3306, 'tcp', 'mysql', 'MySQL and MariaDB default', 'Default MySQL dan MariaDB'),
      P(3389, 'tcp', 'ms-wbt-server', 'Remote Desktop (RDP)', 'Remote Desktop (RDP)'),
      P(5060, 'tcp/udp', 'sip', 'VoIP call signalling (SIP)', 'Sinyal panggilan VoIP (SIP)'),
      P(5432, 'tcp', 'postgresql', 'PostgreSQL default', 'Default PostgreSQL'),
      P(5672, 'tcp', 'amqp', 'RabbitMQ and AMQP 0-9-1 default', 'Default RabbitMQ dan AMQP 0-9-1'),
      P(5900, 'tcp', 'vnc', 'VNC remote screen (RFB)', 'Layar jarak jauh VNC (RFB)'),
      P(6379, 'tcp', 'redis', 'Redis default', 'Default Redis', true),
      P(8080, 'tcp', 'http-alt', 'Alternate web port, often proxies and dev servers', 'Port web alternatif, sering untuk proxy dan server pengembangan'),
      P(8443, 'tcp', 'https-alt', 'Alternate HTTPS, often admin panels', 'HTTPS alternatif, sering untuk panel admin', true),
      P(9092, 'tcp', 'kafka', 'Kafka broker default', 'Default broker Kafka', true),
      P(9200, 'tcp', 'elasticsearch', 'Elasticsearch HTTP API default', 'Default API HTTP Elasticsearch', true),
      P(11211, 'tcp/udp', 'memcached', 'Memcached default', 'Default Memcached', true),
      P(27017, 'tcp', 'mongodb', 'MongoDB default', 'Default MongoDB', true),
      P(51820, 'udp', 'wireguard', 'WireGuard default', 'Default WireGuard', true),
    ],
  },
}
