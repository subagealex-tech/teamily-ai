// @ts-nocheck
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { ProseMirrorBinding } from 'y-prosemirror';
import { Schema } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

export interface ArtifactDocument {
  id: string;
  type: 'document' | 'code' | 'design' | 'spreadsheet' | 'presentation' | 'kanban' | 'whiteboard' | 'webpage';
  title: string;
  content: Y.Doc;
  awareness: any;
  provider: WebsocketProvider | null;
  bindings: Map<string, ProseMirrorBinding>;
}

export interface CollaborationUser {
  id: string;
  name: string;
  color: string;
  cursor?: { anchor: number; head: number };
  selection?: Range;
}

class ArtifactStudio {
  private documents = new Map<string, ArtifactDocument>();
  private wsUrl: string;

  constructor(wsUrl: string = 'ws://localhost:1234') {
    this.wsUrl = wsUrl;
  }

  async createDocument(
    id: string,
    type: ArtifactDocument['type'],
    title: string,
    initialContent?: string
  ): Promise<ArtifactDocument> {
    const doc = new Y.Doc();
    
    // Initialize with content if provided
    if (initialContent) {
      const yText = doc.getText('content');
      yText.insert(0, initialContent);
    }

    const provider = new WebsocketProvider(this.wsUrl, id, doc, {
      connect: true,
    });

    const artifactDoc: ArtifactDocument = {
      id,
      type,
      title,
      content: doc,
      awareness: provider.awareness,
      provider,
      bindings: new Map(),
    };

    this.documents.set(id, artifactDoc);
    return artifactDoc;
  }

  getDocument(id: string): ArtifactDocument | undefined {
    return this.documents.get(id);
  }

  async connectToDocument(id: string): Promise<ArtifactDocument | null> {
    let doc = this.documents.get(id);
    
    if (!doc) {
      // Fetch from server and create
      try {
        const response = await fetch(`/api/artifacts/${id}`);
        if (!response.ok) return null;
        const data = await response.json();
        doc = await this.createDocument(id, data.type, data.title, data.content);
      } catch {
        return null;
      }
    }

    if (doc.provider && doc.provider.wsconnected) {
      return doc;
    }

    // Reconnect if needed
    if (doc.provider) {
      doc.provider.connect();
    }

    return doc;
  }

  disconnectDocument(id: string): void {
    const doc = this.documents.get(id);
    if (doc?.provider) {
      doc.provider.disconnect();
      doc.provider.destroy();
      doc.provider = null;
    }
  }

  destroyDocument(id: string): void {
    this.disconnectDocument(id);
    this.documents.delete(id);
  }

  // Create ProseMirror binding for rich text editing
  createProseMirrorBinding(
    docId: string,
    schema: Schema,
    view: EditorView
  ): ProseMirrorBinding | null {
    const doc = this.documents.get(docId);
    if (!doc) return null;

    const yText = doc.content.getText('content');
    const binding = new ProseMirrorBinding(yText, view.state, view.dispatch);
    doc.bindings.set('prosemirror', binding);
    return binding;
  }

  // Code editor binding (using CodeMirror 6 or Monaco)
  createCodeBinding(docId: string, language: string): Y.Text {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    return doc.content.getText(`code:${language}`);
  }

  // Spreadsheet binding (using a grid-like structure)
  createSpreadsheetBinding(docId: string): Y.Map<unknown> {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    return doc.content.getMap('spreadsheet');
  }

  // Kanban board binding
  createKanbanBinding(docId: string): Y.Map<Y.Array<Y.Map<unknown>>> {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    return doc.content.getMap('kanban');
  }

  // Whiteboard binding (using Y.Array for shapes)
  createWhiteboardBinding(docId: string): Y.Array<Y.Map<unknown>> {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    return doc.content.getArray('whiteboard');
  }

  // Get connected users
  getConnectedUsers(docId: string): CollaborationUser[] {
    const doc = this.documents.get(docId);
    if (!doc?.awareness) return [];

    const users: CollaborationUser[] = [];
    doc.awareness.getStates().forEach((state, clientId) => {
      if (state.user) {
        users.push({
          id: clientId.toString(),
          name: state.user.name,
          color: state.user.color,
          cursor: state.cursor,
        });
      }
    });
    return users;
  }

  // Set local user info
  setLocalUser(docId: string, user: { name: string; color: string }): void {
    const doc = this.documents.get(docId);
    if (doc?.awareness) {
      doc.awareness.setLocalStateField('user', user);
    }
  }

  // Update cursor position
  updateCursor(docId: string, anchor: number, head: number): void {
    const doc = this.documents.get(docId);
    if (doc?.awareness) {
      doc.awareness.setLocalStateField('cursor', { anchor, head });
    }
  }

  // Export document content
  exportDocument(docId: string, format: 'json' | 'text' | 'html' = 'json'): string | object {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');

    if (format === 'text') {
      return doc.content.getText('content').toString();
    }

    if (format === 'json') {
      const state: Record<string, unknown> = {};
      doc.content.transact(() => {
        doc.content.getMap('content').forEach((value, key) => {
          if (value instanceof Y.Text) {
            state[key] = value.toString();
          } else if (value instanceof Y.Array) {
            state[key] = value.toArray();
          } else if (value instanceof Y.Map) {
            const obj: Record<string, unknown> = {};
            value.forEach((v, k) => { obj[k] = v; });
            state[key] = obj;
          } else {
            state[key] = value;
          }
        });
      });
      return state;
    }

    return '';
  }

  // Import document content
  importDocument(docId: string, content: Record<string, unknown>): void {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');

    doc.content.transact(() => {
      Object.entries(content).forEach(([key, value]) => {
        if (typeof value === 'string') {
          const yText = doc.content.getText(key);
          yText.delete(0, yText.length);
          yText.insert(0, value);
        } else if (Array.isArray(value)) {
          const yArray = doc.content.getArray(key);
          yArray.delete(0, yArray.length);
          yArray.insert(0, value);
        } else if (typeof value === 'object' && value !== null) {
          const yMap = doc.content.getMap(key);
          yMap.clear();
          Object.entries(value).forEach(([k, v]) => yMap.set(k, v));
        }
      });
    });
  }

  // Version history
  getVersionHistory(docId: string): Array<{ version: number; timestamp: number; author: string }> {
    // This would integrate with a version history provider
    return [];
  }

  // Create snapshot
  createSnapshot(docId: string): Uint8Array {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    return Y.encodeStateAsUpdate(doc.content);
  }

  // Restore snapshot
  restoreSnapshot(docId: string, snapshot: Uint8Array): void {
    const doc = this.documents.get(docId);
    if (!doc) throw new Error('Document not found');
    Y.applyUpdate(doc.content, snapshot);
  }
}

export const artifactStudio = new ArtifactStudio(
  process.env.YJS_WS_URL || 'ws://localhost:1234'
);