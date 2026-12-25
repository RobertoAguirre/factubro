import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'api.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FactuBroApp());
}

class FactuBroApp extends StatelessWidget {
  const FactuBroApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FactuBro',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1F6B4A)),
        useMaterial3: true,
      ),
      home: const Gate(),
    );
  }
}

class Gate extends StatefulWidget {
  const Gate({super.key});
  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  bool? logged;

  @override
  void initState() {
    super.initState();
    Api.token().then((t) => setState(() => logged = t != null));
  }

  @override
  Widget build(BuildContext context) {
    if (logged == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return logged! ? const HomeScreen() : const LoginScreen();
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final email = TextEditingController();
  final password = TextEditingController();
  String? error;
  bool loading = false;
  bool register = false;

  Future<void> submit() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final data = await Api.request(
        register ? '/auth/register' : '/auth/login',
        method: 'POST',
        body: {'email': email.text.trim(), 'password': password.text},
      );
      await Api.saveSession(data['token'], data['user']);
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text('FactuBro', style: TextStyle(fontSize: 32, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            const Text('Entra, toma la foto y listo.'),
            const SizedBox(height: 24),
            TextField(controller: email, decoration: const InputDecoration(labelText: 'Email'), keyboardType: TextInputType.emailAddress),
            TextField(controller: password, decoration: const InputDecoration(labelText: 'Contraseña'), obscureText: true),
            if (error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error!, style: const TextStyle(color: Colors.red))),
            const SizedBox(height: 16),
            FilledButton(onPressed: loading ? null : submit, child: Text(register ? 'Crear cuenta' : 'Entrar')),
            TextButton(
              onPressed: () => setState(() => register = !register),
              child: Text(register ? 'Ya tengo cuenta' : 'Crear cuenta'),
            ),
          ],
        ),
      ),
    );
  }
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Map<String, dynamic>? me;
  List tickets = [];
  String? error;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    refresh();
  }

  Future<void> refresh() async {
    try {
      final profile = await Api.request('/me');
      final list = await Api.request('/tickets');
      setState(() {
        me = Map<String, dynamic>.from(profile);
        tickets = list as List;
        error = null;
      });
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> takePhoto() async {
    final picker = ImagePicker();
    final shot = await picker.pickImage(source: ImageSource.camera, imageQuality: 85);
    if (shot == null) return;
    setState(() => busy = true);
    try {
      final rfcs = (me?['rfcs'] as List?) ?? [];
      final rfc = rfcs.cast<Map>().firstWhere((r) => r['is_default'] == true || r['is_default'] == 1, orElse: () => rfcs.isNotEmpty ? rfcs.first as Map : {});
      await Api.uploadTicket(shot.path, rfcId: rfc['id'] as String?);
      await refresh();
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> logout() async {
    await Api.clear();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => const LoginScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final fiscal = me?['fiscal'] as Map?;
    final rfcs = (me?['rfcs'] as List?) ?? [];
    return Scaffold(
      appBar: AppBar(
        title: const Text('FactuBro'),
        actions: [IconButton(onPressed: logout, icon: const Icon(Icons.logout))],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: busy ? null : takePhoto,
        icon: const Icon(Icons.photo_camera),
        label: Text(busy ? 'Subiendo...' : 'Tomar ticket'),
      ),
      body: RefreshIndicator(
        onRefresh: refresh,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (fiscal != null) Text('${fiscal['today']} · Chihuahua'),
            if (fiscal?['monthCloseWarning'] != null)
              Card(
                color: const Color(0xFFF3E0C8),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text(fiscal!['monthCloseWarning'] as String),
                ),
              ),
            if (rfcs.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(12),
                  child: Text('Da de alta tus RFC en la web: negocio y persona física.'),
                ),
              ),
            if (error != null) Text(error!, style: const TextStyle(color: Colors.red)),
            const SizedBox(height: 12),
            const Text('Tickets', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
            ...tickets.map((t) {
              final ticket = t as Map;
              return ListTile(
                title: Text(ticket['merchant'] ?? 'Ticket'),
                subtitle: Text(ticket['status'] ?? ''),
              );
            }),
            if (tickets.isEmpty) const Text('Aún no hay tickets. Toca Tomar ticket.'),
          ],
        ),
      ),
    );
  }
}
