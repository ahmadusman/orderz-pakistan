import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import CSVImportDialog from '@/components/menu/CSVImportDialog';
import { Sparkles, Image as ImageIcon, Loader2, Wand2, FileSpreadsheet } from 'lucide-react';
import { generateMenuImage } from '@/lib/menuImage';

const buildItemPrompt = (item) =>
  `A single ${item.name}${item.description ? `, ${item.description}` : ''}, extreme close-up macro shot, filling most of the frame, on a plain neutral background. Studio food photography, one item only, centred, shallow depth of field, soft natural lighting, no table setting, no cutlery, no garnish props, no other dishes, no hands, no text or logos. Square format.`;

const buildCategoryPrompt = (cat) =>
  `A single ${cat.name}${cat.description ? `, ${cat.description}` : ''}, extreme close-up macro shot, filling most of the frame, on a plain neutral background. Studio food photography, one item only, centred, shallow depth of field, soft natural lighting, no table setting, no cutlery, no garnish props, no other dishes, no hands, no text or logos. Square format.`;

export default function MenuCsvImportStep({ vendorId, categories = [], menuItems = [] }) {
  const queryClient = useQueryClient();
  const [generatingItems, setGeneratingItems] = useState(false);
  const [generatingCats, setGeneratingCats] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, name: '', done: 0, failed: 0 });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['onboarding-menu-items'] });
    queryClient.invalidateQueries({ queryKey: ['onboarding-categories'] });
    queryClient.invalidateQueries({ queryKey: ['menu-items'] });
    queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const runBulk = async (targets, buildPrompt, updateFn, key, label) => {
    if (!targets.length) { toast.info(`No ${label} to generate images for.`); return; }
    if (!await confirmDialog({ title: 'Please confirm', body: `This will generate AI images for ${targets.length} ${label} based on each one's name and description. This may take a few minutes. Continue?`, tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel' })) return;
    const isItems = key === 'items';
    if (isItems) setGeneratingItems(true); else setGeneratingCats(true);
    setProgress({ current: 0, total: targets.length, name: '', done: 0, failed: 0 });
    let done = 0, failed = 0;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      setProgress({ current: i, total: targets.length, name: target.name, done, failed });
      try {
        const url = await generateMenuImage(buildPrompt(target));
        await updateFn(target.id, { image_url: url });
        done++;
      } catch (e) {
        console.error(`Failed for ${target.name}:`, e);
        failed++;
      }
      queryClient.invalidateQueries({ queryKey: isItems ? ['onboarding-menu-items'] : ['onboarding-categories'] });
    }
    setProgress({ current: targets.length, total: targets.length, name: '', done, failed });
    if (isItems) setGeneratingItems(false); else setGeneratingCats(false);
    refresh();
  };

  const generateAllItemImages = () =>
    runBulk(menuItems.filter(i => i && i.is_available), buildItemPrompt, base44.entities.MenuItem.update, 'items', 'available menu items');
  const generateAllCategoryImages = () =>
    runBulk(categories.filter(c => c), buildCategoryPrompt, base44.entities.Category.update, 'cats', 'categories');

  const itemsWithoutImages = menuItems.filter(i => i && !i.image_url).length;
  const catsWithoutImages = categories.filter(c => c && !c.image_url).length;
  const busy = generatingItems || generatingCats;

  return (
    <Card className="border-2 border-purple-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-purple-600" />
          Bulk Import & AI Images
        </CardTitle>
        <CardDescription>Upload a CSV to load your categories & menu items, then generate AI photos from each product's specifications</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* CSV import */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-purple-50 rounded-lg">
          <div>
            <p className="font-medium text-purple-900">1. Import from CSV</p>
            <p className="text-sm text-purple-700">Upload a CSV with your menu — categories are created automatically from the <code>category</code> column.</p>
          </div>
          <CSVImportDialog vendorId={vendorId} categories={categories} onImportComplete={refresh}>
            <Button className="bg-purple-600 hover:bg-purple-700">
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Upload CSV
            </Button>
          </CSVImportDialog>
        </div>

        {/* AI image generation */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="p-4 border rounded-lg space-y-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-green-600" />
              <p className="font-medium text-sm">Menu Item Images</p>
            </div>
            <p className="text-xs text-gray-500">{menuItems.length} items • {itemsWithoutImages} missing images</p>
            <Button onClick={generateAllItemImages} disabled={busy || menuItems.length === 0} className="w-full bg-green-600 hover:bg-green-700">
              {generatingItems ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wand2 className="w-4 h-4 mr-2" />}
              {generatingItems ? 'Generating...' : 'Generate All Item Images'}
            </Button>
          </div>
          <div className="p-4 border rounded-lg space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <p className="font-medium text-sm">Category Images</p>
            </div>
            <p className="text-xs text-gray-500">{categories.length} categories • {catsWithoutImages} missing images</p>
            <Button onClick={generateAllCategoryImages} disabled={busy || categories.length === 0} className="w-full bg-blue-600 hover:bg-blue-700">
              {generatingCats ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wand2 className="w-4 h-4 mr-2" />}
              {generatingCats ? 'Generating...' : 'Generate All Category Images'}
            </Button>
          </div>
        </div>

        {busy && (
          <div className="space-y-2 p-4 bg-gray-50 rounded-lg">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{generatingItems ? 'Generating item images' : 'Generating category images'}</span>
              <span className="text-gray-500">{progress.current}/{progress.total}</span>
            </div>
            <Progress value={progress.total ? (progress.current / progress.total) * 100 : 0} />
            <p className="text-xs text-gray-500">Now: {progress.name || '...'} • Done: {progress.done} • Failed: {progress.failed}</p>
          </div>
        )}

        {menuItems.length === 0 && (
          <p className="text-xs text-gray-400 text-center">Upload a CSV first to load items, then generate their AI images.</p>
        )}
      </CardContent>
    </Card>
  );
}