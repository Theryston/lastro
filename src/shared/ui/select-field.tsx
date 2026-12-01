import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import {
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import colors from "./colors.json";

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      className="font-body text-body text-negative"
    >
      {message}
    </Text>
  );
}

export function SelectTrigger({
  triggerRef,
  label,
  placeholder,
  selectedLabel,
  selectedIcon,
  open,
  disabled = false,
  presentation = "popover",
  onPress,
}: {
  triggerRef?: Ref<View>;
  label: string;
  placeholder: string;
  selectedLabel?: string;
  selectedIcon?: ReactNode;
  open: boolean;
  disabled?: boolean;
  presentation?: "popover" | "dialog";
  onPress: () => void;
}) {
  const displayLabel = selectedLabel ?? placeholder;
  const opensDialog = presentation === "dialog";

  return (
    <>
      <Text className="font-strong text-caption text-ink">{label}</Text>
      <Pressable
        ref={triggerRef}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: displayLabel }}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={onPress}
        className={`min-h-11 flex-row items-center justify-between gap-2 rounded-field border border-line bg-surface px-3 py-2 ${opensDialog ? "active:opacity-75" : ""}`}
      >
        <View className="shrink flex-row items-center gap-2">
          {selectedIcon}
          <Text
            className={`shrink font-body text-body ${selectedLabel === undefined ? "text-muted" : "text-ink"}`}
          >
            {displayLabel}
          </Text>
        </View>
        {(!disabled || opensDialog) && (
          <Image
            accessible={false}
            source={require("./assets/chevron-right.png")}
            tintColor={colors.muted}
            className={open && !opensDialog ? "-rotate-90" : "rotate-90"}
          />
        )}
      </Pressable>
    </>
  );
}

export function SelectField<Value extends string>({
  label,
  placeholder,
  options,
  value,
  open,
  disabled = false,
  onToggle,
  onSelect,
  error,
}: {
  label: string;
  placeholder: string;
  options: readonly { value: Value; label: string }[];
  value: string;
  open: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onSelect: (value: Value) => void;
  error?: string;
}) {
  const trigger = useRef<View>(null);
  const selectedOption = options.find((option) => option.value === value);

  return (
    <View className="gap-1.5">
      <SelectTrigger
        triggerRef={trigger}
        label={label}
        placeholder={placeholder}
        selectedLabel={selectedOption?.label}
        open={open}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          onToggle();
        }}
      />
      {open && !disabled && (
        <SelectPopover
          trigger={trigger}
          optionCount={options.length}
          onClose={onToggle}
        >
          {options.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === option.value }}
              onPress={() => onSelect(option.value)}
              className={`min-h-11 justify-center rounded-field px-2 py-2 active:opacity-75 ${value === option.value ? "bg-mint" : ""}`}
            >
              <Text className="font-body text-body text-ink">
                {option.label}
              </Text>
            </Pressable>
          ))}
        </SelectPopover>
      )}
      <FieldError message={error} />
    </View>
  );
}

const menuGap = 6;

function subscribeToKeyboardVisibility(onChange: () => void) {
  const show = Keyboard.addListener("keyboardDidShow", onChange);
  const hide = Keyboard.addListener("keyboardDidHide", onChange);
  return () => {
    show.remove();
    hide.remove();
  };
}

function SelectPopover({
  trigger,
  optionCount,
  onClose,
  children,
}: {
  trigger: RefObject<View | null>;
  optionCount: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const overlay = useRef<View>(null);
  const { top: topInset, bottom: bottomInset } = useSafeAreaInsets();
  const [placement, setPlacement] = useState<ViewStyle>();
  const keyboardVisible = useSyncExternalStore(
    subscribeToKeyboardVisibility,
    () => Keyboard.isVisible(),
  );

  const positionMenu = useCallback(() => {
    overlay.current?.measureInWindow((overlayX, overlayY, _, overlayHeight) => {
      trigger.current?.measureInWindow((x, y, width, height) => {
        if (!overlayHeight || !width || !height) return;

        const triggerTop = y - overlayY;
        const triggerBottom = triggerTop + height;
        const spaceAbove = triggerTop - topInset - menuGap;
        const spaceBelow =
          overlayHeight - bottomInset - triggerBottom - menuGap;
        const preferredHeight = optionCount * 44 + 10;
        const opensBelow =
          spaceBelow >= preferredHeight || spaceBelow >= spaceAbove;

        setPlacement({
          left: x - overlayX,
          width,
          maxHeight: Math.max(0, opensBelow ? spaceBelow : spaceAbove),
          ...(opensBelow
            ? { top: triggerBottom + menuGap }
            : { bottom: overlayHeight - triggerTop + menuGap }),
        });
      });
    });
  }, [bottomInset, optionCount, topInset, trigger]);

  // The form needs to finish resizing before the modal measures the trigger.
  if (keyboardVisible) return null;

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onShow={positionMenu}
    >
      <View
        ref={overlay}
        collapsable={false}
        style={{ flex: 1 }}
        onLayout={positionMenu}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          importantForAccessibility="no"
          onPress={onClose}
        />
        {placement && (
          <View
            className="absolute rounded-field border border-line bg-surface shadow-sm"
            style={placement}
            accessibilityViewIsModal
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <View className="p-1">{children}</View>
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}
