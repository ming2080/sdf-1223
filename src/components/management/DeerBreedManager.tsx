import React, { useMemo, useState } from 'react';
import { DeerBreedRecord } from '../../types/deer';
import {
  BookOpen,
  Search,
  Plus,
  Pencil,
  Trash2,
  Eye,
  X,
  Check,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

interface DeerBreedManagerProps {
  breeds: DeerBreedRecord[];
  onSaveBreed: (breed: DeerBreedRecord, isNew: boolean) => void;
  onDeleteBreed: (breedId: string) => void;
}

export const DeerBreedManager: React.FC<DeerBreedManagerProps> = ({
  breeds,
  onSaveBreed,
  onDeleteBreed,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // 新增 / 编辑弹窗状态
  const [formOpen, setFormOpen] = useState(false);
  const [editingBreed, setEditingBreed] = useState<DeerBreedRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    id: '',
    code: '',
    name: '',
    createdAt: '',
    description: '',
  });

  // 查看 / 删除弹窗状态
  const [viewingBreed, setViewingBreed] = useState<DeerBreedRecord | null>(null);
  const [deletingBreed, setDeletingBreed] = useState<DeerBreedRecord | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const filteredBreeds = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return breeds;
    return breeds.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
    );
  }, [breeds, searchTerm]);

  const formatNow = () =>
    new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-');

  const openCreateModal = () => {
    const nextNum = String(breeds.length + 1).padStart(3, '0');
    setEditingBreed(null);
    setFormError(null);
    setFormState({
      id: `BREED-${Date.now()}`,
      code: `LZ-${nextNum}`,
      name: '',
      createdAt: formatNow(),
      description: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (breed: DeerBreedRecord) => {
    setEditingBreed(breed);
    setFormError(null);
    setFormState({
      id: breed.id,
      code: breed.code,
      name: breed.name,
      createdAt: breed.createdAt,
      description: breed.description,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formState.code.trim();
    const cleanName = formState.name.trim();
    const cleanDesc = formState.description.trim();

    if (!cleanCode || !cleanName) {
      setFormError('请完整填写鹿种编号与鹿种名称');
      return;
    }

    const codeExists = breeds.some(
      (b) => b.code.toLowerCase() === cleanCode.toLowerCase() && b.id !== editingBreed?.id
    );
    if (codeExists) {
      setFormError(`鹿种编号「${cleanCode}」已存在，请更换编号`);
      return;
    }

    const nameExists = breeds.some(
      (b) => b.name.toLowerCase() === cleanName.toLowerCase() && b.id !== editingBreed?.id
    );
    if (nameExists) {
      setFormError(`鹿种名称「${cleanName}」已存在`);
      return;
    }

    const payload: DeerBreedRecord = {
      id: editingBreed ? editingBreed.id : formState.id,
      code: cleanCode,
      name: cleanName,
      createdAt: editingBreed ? editingBreed.createdAt : formatNow(),
      description: cleanDesc || '-',
    };

    onSaveBreed(payload, !editingBreed);
    setFormOpen(false);
    setFormError(null);
    showNotice(editingBreed ? `已更新鹿种「${cleanName}」信息` : `已新增鹿种「${cleanName}」`);
  };

  const handleConfirmDelete = () => {
    if (!deletingBreed) return;
    onDeleteBreed(deletingBreed.id);
    if (viewingBreed?.id === deletingBreed.id) setViewingBreed(null);
    showNotice(`已删除鹿种「${deletingBreed.name}」`);
    setDeletingBreed(null);
  };

  return (
    <div className="space-y-4">
      {/* 顶部标题栏 */}
      <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-xs shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">鹿种管理</h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-semibold tabular-nums">
                共 {breeds.length} 个品种
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              维护养殖场鹿种基础档案，包含鹿种编号、鹿种名称、创建时间与品种描述信息。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新增鹿种</span>
        </button>
      </div>

      {/* 操作反馈横幅 */}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 检索工具栏 + 鹿种台账表 */}
      <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="搜索鹿种编号 / 鹿种名称 / 描述..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-[#f6faf7] border border-[#d6e4db] text-xs text-slate-800 pl-9 pr-3 py-1.5 rounded-lg w-72 focus:border-emerald-600 focus:bg-white focus:outline-none transition-colors"
              />
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置</span>
              </button>
            )}
          </div>

          <span className="text-xs text-slate-500">
            匹配结果{' '}
            <strong className="font-mono tabular-nums text-emerald-700">
              {filteredBreeds.length}
            </strong>{' '}
            条
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap w-14">序号</th>
                <th className="px-4 py-3 whitespace-nowrap">鹿种编号</th>
                <th className="px-4 py-3 whitespace-nowrap">鹿种名称</th>
                <th className="px-4 py-3 whitespace-nowrap">创建时间</th>
                <th className="px-4 py-3 whitespace-nowrap">描述</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBreeds.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    暂无匹配的鹿种记录，请调整搜索条件或点击右上角「新增鹿种」。
                  </td>
                </tr>
              ) : (
                filteredBreeds.map((breed, idx) => (
                  <tr key={breed.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                      {breed.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {breed.name}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {breed.createdAt}
                    </td>
                    <td
                      className="px-4 py-3 text-slate-600 max-w-md truncate"
                      title={breed.description}
                    >
                      {breed.description || '-'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingBreed(breed)}
                          className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          查看
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(breed)}
                          className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBreed(breed)}
                          className="px-2 py-1 rounded-md text-[11px] text-rose-600 hover:bg-rose-50 border border-rose-200 inline-flex items-center cursor-pointer"
                          title="删除该鹿种"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 新增 / 编辑鹿种弹窗 */}
      {formOpen && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingBreed ? '编辑鹿种信息' : '新增鹿种'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护鹿种编号、鹿种名称与品种描述信息
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">鹿种编号 *</label>
                  <input
                    type="text"
                    required
                    value={formState.code}
                    onChange={(e) => {
                      setFormState({ ...formState, code: e.target.value });
                      setFormError(null);
                    }}
                    placeholder="如 LZ-004"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">鹿种名称 *</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => {
                      setFormState({ ...formState, name: e.target.value });
                      setFormError(null);
                    }}
                    placeholder="如 东丰梅花鹿"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {editingBreed && (
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">创建时间</label>
                  <input
                    type="text"
                    disabled
                    value={formState.createdAt}
                    className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-500 cursor-not-allowed"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-700 font-semibold mb-1">描述</label>
                <textarea
                  rows={4}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  placeholder="请输入该鹿种的形态特征、产茸特性或养殖适应性说明..."
                  className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none resize-none"
                />
              </div>

              {formError && <p className="text-xs text-rose-600 font-medium">{formError}</p>}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  {editingBreed ? '保存修改' : '确认新增'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 查看鹿种详情弹窗 */}
      {viewingBreed && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setViewingBreed(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">鹿种详情</h3>
              <button
                type="button"
                onClick={() => setViewingBreed(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 rounded-lg p-3">
                <div className="text-slate-400 mb-1">鹿种编号</div>
                <div className="font-mono font-bold text-blue-700">{viewingBreed.code}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <div className="text-slate-400 mb-1">鹿种名称</div>
                <div className="font-semibold text-slate-900">{viewingBreed.name}</div>
              </div>
              <div className="col-span-2 bg-slate-50 rounded-lg p-3">
                <div className="text-slate-400 mb-1">创建时间</div>
                <div className="font-mono text-slate-700">{viewingBreed.createdAt}</div>
              </div>
              <div className="col-span-2 bg-slate-50 rounded-lg p-3">
                <div className="text-slate-400 mb-1">描述</div>
                <div className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {viewingBreed.description || '-'}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  const target = viewingBreed;
                  setViewingBreed(null);
                  openEditModal(target);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>编辑鹿种</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingBreed(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 删除确认弹窗 */}
      {deletingBreed && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setDeletingBreed(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">确认删除该鹿种？</h3>
                  <p className="text-slate-600 mt-1 leading-relaxed">
                    即将删除鹿种「<strong className="text-slate-900">{deletingBreed.name}</strong>」（编号：
                    <span className="font-mono text-blue-700">{deletingBreed.code}</span>），删除后不可恢复。
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeletingBreed(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
