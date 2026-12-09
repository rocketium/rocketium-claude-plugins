#!/usr/bin/perl
# PSD Adapt local page server (stock macOS Perl). Loopback only, token required.
# Usage: server.pl <token> <ui_dir> <upload_dir>
# GET /file serves only a file whose exact path appears in the state the plugin pushed.
# stdout: "READY <port>" then one JSON line per page action. The plugin pushes state with POST /state.
use strict; use warnings; use IO::Socket::INET; use IO::Handle;
my ($TOKEN, $UI, $UP) = @ARGV; mkdir $UP unless -d $UP; STDOUT->autoflush(1);
my $srv = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => 0, Listen => 16, ReuseAddr => 1, Proto => 'tcp') or die "listen: $!";
print "READY ", $srv->sockport, "\n";
my $state = '{}'; my $ver = 0;
my %types = (html => 'text/html; charset=utf-8', js => 'text/javascript', css => 'text/css', svg => 'image/svg+xml', png => 'image/png', woff2 => 'font/woff2', json => 'application/json');
sub reply { my ($c, $code, $type, $body) = @_; $body //= '';
  print $c "HTTP/1.1 $code\r\nContent-Type: $type\r\nContent-Length: " . length($body) . "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n$body"; }
while (my $c = $srv->accept) {
  $c->autoflush(1); my $line = <$c>; next unless defined $line;
  my ($m, $path) = $line =~ m{^(\w+)\s+(\S+)}; my %h;
  while (my $l = <$c>) { last if $l =~ /^\r?\n$/; $h{lc $1} = $2 if $l =~ /^([^:]+):\s*(.*?)\r?$/; }
  my ($p, $q) = split /\?/, ($path // '/'), 2; $q //= ''; my %qs = map { my ($k, $v) = split /=/, $_, 2; ($k, $v // '') } split /&/, $q;
  my $tok = $qs{t} // $h{'x-token'} // '';
  if ($tok ne $TOKEN) { reply($c, '403 Forbidden', 'text/plain', 'bad token'); close $c; next; }
  my $len = $h{'content-length'} // 0;
  if ($m eq 'POST' && $p eq '/upload') {
    my $name = $qs{name} // 'file'; $name =~ s{[^A-Za-z0-9._ -]+}{_}g; $name =~ s/^\.+//; $name ||= 'file';
    my $dest = "$UP/$name"; open(my $f, '>', $dest) or do { reply($c, '500 Error', 'text/plain', "cannot write"); close $c; next };
    binmode $f; binmode $c; my $left = $len; my $buf;
    while ($left > 0) { my $n = read($c, $buf, $left > 1048576 ? 1048576 : $left); last unless $n; print $f $buf; $left -= $n; }
    close $f; my $js = $dest; $js =~ s/(["\\])/\\$1/g;
    reply($c, '200 OK', 'application/json', qq({"ok":true,"path":"$js","bytes":$len})); close $c; next;
  }
  my $body = ''; read($c, $body, $len) if $len;
  if ($m eq 'POST' && $p eq '/action') { $body =~ s/[\r\n]+/ /g; print "$body\n"; reply($c, '200 OK', 'application/json', '{"ok":true}'); }
  elsif ($m eq 'POST' && $p eq '/state') { $state = $body; $ver++; reply($c, '200 OK', 'application/json', '{"ok":true}'); }
  elsif ($m eq 'GET' && $p eq '/file') { my $fp = $qs{p} // ''; $fp =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/eg;
    my ($serve) = $state =~ /"_serve":\[(.*)\]\}\s*$/s; $serve //= '';
    if ($fp eq '' || $fp =~ m{\.\.} || index($serve, '"' . $fp . '"') < 0 || !-f $fp) { reply($c, '404 Not Found', 'text/plain', 'not found'); }
    else { open(my $f, '<', $fp); binmode $f; local $/; my $d = <$f>; close $f; my ($ext) = $fp =~ /\.(\w+)$/; reply($c, '200 OK', $types{lc($ext // '')} // 'application/octet-stream', $d); } }
  elsif ($m eq 'GET' && $p eq '/state') { reply($c, '200 OK', 'application/json', qq({"v":$ver,"state":$state})); }
  elsif ($m eq 'GET') { my $file = $p eq '/' ? 'index.html' : substr($p, 1);
    if ($file =~ m{\.\.} || !-f "$UI/$file") { reply($c, '404 Not Found', 'text/plain', 'not found'); }
    else { open(my $f, '<', "$UI/$file"); binmode $f; local $/; my $d = <$f>; close $f; my ($ext) = $file =~ /\.(\w+)$/; reply($c, '200 OK', $types{$ext // ''} // 'application/octet-stream', $d); } }
  else { reply($c, '405 Method Not Allowed', 'text/plain', ''); }
  close $c;
}
