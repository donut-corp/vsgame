const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

class SceneTreeProvider {
  constructor() {
    this.nodes = [
      { label: 'Main Camera', children: [] },
      { label: 'Directional Light', children: [] },
      { label: 'Grid', children: [] }
    ];
  }
  refresh(name) {
    this.nodes.push({ label: name, children: [] });
    this._onDidChangeTreeData.fire();
  }
  getTreeItem(el) {
    const collapsible = el.children.length
      ? vscode.TreeItemCollapsibleState.Collapsed
      : vscode.TreeItemCollapsibleState.None;
    return new vscode.TreeItem(el.label, collapsible);
  }
  getChildren(el) {
    return el ? el.children : this.nodes;
  }
}
SceneTreeProvider.prototype._onDidChangeTreeData = new vscode.EventEmitter();

class AssetsTreeProvider {
  getTreeItem(name) {
    return new vscode.TreeItem(name, vscode.TreeItemCollapsibleState.None);
  }
  async getChildren() {
    if (!vscode.workspace.workspaceFolders) return [];
    const files = await vscode.workspace.findFiles(
      '**/*.{obj,glb,gltf,fbx}', '**/node_modules/**', 50
    );
    return files.map(f => f.path.split('/').pop());
  }
}

let currentWebview = null;
let sceneProvider = null;

class ViewportProvider {
  resolveWebviewView(webviewView) {
    currentWebview = webviewView.webview;
    webviewView.webview.options = { enableScripts: true, retainContextWhenHidden: true };
    webviewView.webview.html = getHtml();
  }
}

function getHtml() {
  return `<!DOCTYPE html>
<html><head><style>
body,html{margin:0;height:100%;overflow:hidden;background:#1e1e1e;}
#hint{position:absolute;top:8px;left:8px;color:#888;font-family:sans-serif;font-size:11px;pointer-events:none;}
</style></head>
<body>
<div id="hint">Arraste OBJ/GLB/GLTF/FBX aqui ou use o botão de upload</div>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/OBJLoader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/FBXLoader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/inflate.min.js"></script>
<script>
const vscodeApi = acquireVsCodeApi();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e1e1e);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.01, 5000);
camera.position.set(4, 3, 6);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.GridHelper(20, 20, 0x444444, 0x2a2a2a));
scene.add(new THREE.AxesHelper(2));
scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

let currentModel = null;

function clearModel() {
  if (currentModel) { scene.remove(currentModel); currentModel = null; }
}

function frameObject(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()).length();
  const center = box.getCenter(new THREE.Vector3());
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(size, size * 0.6, size));
  camera.near = size / 100;
  camera.far = size * 100;
  camera.updateProjectionMatrix();
}

function loadModel(ext, base64) {
  clearModel();
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blobUrl = URL.createObjectURL(new Blob([bytes]));

  if (ext === 'glb' || ext === 'gltf') {
    new THREE.GLTFLoader().load(blobUrl, gltf => {
      currentModel = gltf.scene;
      scene.add(currentModel);
      frameObject(currentModel);
    });
  } else if (ext === 'obj') {
    const text = new TextDecoder().decode(bytes);
    currentModel = new THREE.OBJLoader().parse(text);
    scene.add(currentModel);
    frameObject(currentModel);
  } else if (ext === 'fbx') {
    new THREE.FBXLoader().load(blobUrl, obj => {
      currentModel = obj;
      scene.add(currentModel);
      frameObject(currentModel);
    });
  }
}

window.addEventListener('message', e => {
  const msg = e.data;
  if (msg.type === 'loadModel') loadModel(msg.ext, msg.data);
  if (msg.type === 'resetCamera') {
    camera.position.set(4, 3, 6);
    controls.target.set(0, 0, 0);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Drag and drop direto no viewport
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  const reader = new FileReader();
  reader.onload = () => {
    const base64 = reader.result.split(',')[1];
    loadModel(ext, base64);
  };
  reader.readAsDataURL(file);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
</script>
</body></html>`;
}

function activate(context) {
  sceneProvider = new SceneTreeProvider();
  vscode.window.registerTreeDataProvider('vsgame.scene', sceneProvider);
  vscode.window.registerTreeDataProvider('vsgame.assets', new AssetsTreeProvider());
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('vsgame.viewport', new ViewportProvider())
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vsgame.loadModel', async () => {
      const uris = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { 'Modelos 3D': ['obj', 'glb', 'gltf', 'fbx'] }
      });
      if (!uris || !uris[0] || !currentWebview) return;
      const filePath = uris[0].fsPath;
      const ext = path.extname(filePath).slice(1).toLowerCase();
      const data = fs.readFileSync(filePath).toString('base64');
      currentWebview.postMessage({ type: 'loadModel', ext, data });
      sceneProvider.refresh(path.basename(filePath));
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('vsgame.resetCamera', () => {
      if (currentWebview) currentWebview.postMessage({ type: 'resetCamera' });
    })
  );
}

module.exports = { activate, deactivate: () => {} };
