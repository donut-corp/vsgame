const vscode = require('vscode');

class SceneTreeProvider {
  constructor() {
    this.nodes = [
      { label: 'Main Camera', children: [] },
      { label: 'Directional Light', children: [] },
      { label: 'Cube', children: [] }
    ];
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

class AssetsTreeProvider {
  getTreeItem(name) {
    return new vscode.TreeItem(name, vscode.TreeItemCollapsibleState.None);
  }
  async getChildren() {
    if (!vscode.workspace.workspaceFolders) return [];
    const files = await vscode.workspace.findFiles('**/*', '**/node_modules/**', 50);
    return files.map(f => f.path.split('/').pop());
  }
}

class ViewportProvider {
  resolveWebviewView(webviewView) {
    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = `<!DOCTYPE html>
<html><head><style>body,html{margin:0;height:100%;overflow:hidden;background:#1e1e1e;}</style></head>
<body>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshNormalMaterial();
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);
camera.position.z = 3;
function animate() {
  requestAnimationFrame(animate);
  cube.rotation.x += 0.01;
  cube.rotation.y += 0.01;
  renderer.render(scene, camera);
}
animate();
</script>
</body></html>`;
  }
}

function activate(context) {
  vscode.window.registerTreeDataProvider('vsgame.scene', new SceneTreeProvider());
  vscode.window.registerTreeDataProvider('vsgame.assets', new AssetsTreeProvider());
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('vsgame.viewport', new ViewportProvider())
  );
}

module.exports = { activate, deactivate: () => {} };
