import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2 } from 'lucide-react';

const TYPE_CONFIG = {
  quick_preferences: {
    label: 'AI Quick Preferences',
    response_key: 'preferences',
    schema: {
      type: "object",
      properties: {
        preferences: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Preference name, e.g. No Onions, Extra Cheese" },
              type: { type: "string", enum: ["remove", "add", "adjust"] },
              price_adjustment: { type: "number", description: "Extra charge for this preference (0 if free)" }
            },
            required: ["name", "type", "price_adjustment"]
          }
        }
      },
      required: ["preferences"]
    },
    prompt: (name, description) => `You are a restaurant menu expert. For the menu item "${name}"${description ? ` described as: ${description}` : ''}, generate a list of common quick preferences customers would want (like "No Onions", "Extra Sauce", "Less Spicy", etc.). For each preference, determine: a name, the type (remove=additive removal like "No X", add=extra addition like "Extra Y", adjust=modification like "Less Spicy"), and a reasonable price adjustment (0 for removals/adjustments, small positive number for extras). Return 4-8 preferences.`
  },
  size_variations: {
    label: 'AI Size Variations',
    response_key: 'size_variations',
    schema: {
      type: "object",
      properties: {
        size_variations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Size name, e.g. Small, Medium, Large" },
              price_adjustment: { type: "number", description: "Price difference from base price (can be negative for smaller sizes)" }
            },
            required: ["name", "price_adjustment"]
          }
        }
      },
      required: ["size_variations"]
    },
    prompt: (name, description) => `You are a restaurant menu expert. For the menu item "${name}"${description ? ` described as: ${description}` : ''} with a base price, generate appropriate size variations (e.g. Small/Medium/Large, or Regular/Family, etc.). For each size, provide a name and a reasonable price adjustment relative to the base price (smaller sizes can have negative adjustments, larger sizes positive). Return 2-4 size variations.`
  },
  customization_groups: {
    label: 'AI Customization Groups',
    response_key: 'customization_groups',
    schema: {
      type: "object",
      properties: {
        customization_groups: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Group name, e.g. Choose Protein, Spice Level" },
              is_required: { type: "boolean", description: "Whether the customer must choose an option" },
              selection_type: { type: "string", enum: ["single", "multiple"] },
              options: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string", description: "Option name, e.g. Chicken, Mild, Extra" },
                    price_adjustment: { type: "number", description: "Extra charge for this option (0 if no extra cost)" }
                  },
                  required: ["name", "price_adjustment"]
                }
              }
            },
            required: ["name", "is_required", "selection_type", "options"]
          }
        }
      },
      required: ["customization_groups"]
    },
    prompt: (name, description) => `You are a restaurant menu expert. For the menu item "${name}"${description ? ` described as: ${description}` : ''}, generate appropriate customization groups customers would expect (e.g. "Choose Protein", "Spice Level", "Choose Sauce", "Add Toppings", etc.). For each group, determine: a name, whether it's required, whether it's single or multiple choice, and a list of options with reasonable price adjustments (0 for standard options, positive for premium upgrades). Return 1-4 groups, each with 2-6 options.`
  },
  addons: {
    label: 'AI Extras & Toppings',
    response_key: 'addons',
    schema: {
      type: "object",
      properties: {
        addons: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Add-on name, e.g. Extra Cheese, Bacon, Avocado" },
              price: { type: "number", description: "Price for this add-on" }
            },
            required: ["name", "price"]
          }
        }
      },
      required: ["addons"]
    },
    prompt: (name, description) => `You are a restaurant menu expert. For the menu item "${name}"${description ? ` described as: ${description}` : ''}, generate a list of common extras and toppings customers would want to add (e.g. Extra Cheese, Double Meat, Jalapeños, Bacon, Avocado, Extra Sauce). For each add-on, provide a name and a reasonable price. Return 4-8 add-ons.`
  }
};

export default function AICustomizationButton({ type, itemName, itemDescription, onGenerated, className, label, size = "sm" }) {
  const [generating, setGenerating] = useState(false);
  const config = TYPE_CONFIG[type];

  const handleGenerate = async () => {
    if (!itemName?.trim()) {
      toast.error('Please enter an item name first');
      return;
    }
    setGenerating(true);
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        prompt: config.prompt(itemName, itemDescription),
        response_json_schema: config.schema,
      });
      const data = response[config.response_key || type] || [];
      onGenerated(data);
    } catch (error) {
      console.error('AI generation failed:', error);
      toast.error('Failed to generate AI customization. Please try again.');
    }
    setGenerating(false);
  };

  return (
    <Button
      type="button"
      size={size}
      variant="outline"
      onClick={handleGenerate}
      disabled={generating}
      className={className || "border-purple-300 text-purple-700 hover:bg-purple-50"}
    >
      {generating ? (
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
      ) : (
        <Sparkles className="w-4 h-4 mr-2" />
      )}
      {generating ? 'Generating...' : (label || config.label)}
    </Button>
  );
}