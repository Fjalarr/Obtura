import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  type GestureResponderEvent,
  Image,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/colors';
import type { CaptureMode, GalleryPhoto } from '@/types/camera';
import { formatShutterSpeed } from '@/utils/formatShutterSpeed';
import {
  filterPhotosByMode,
  getFilmFilterOptions,
  groupFilmPhotos,
} from '@/utils/galleryGrouping';

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const GRID_GAP = 4;
const GRID_PADDING = 12;
const TILE_SIZE = Math.floor((SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * 2) / 3);

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ObturaGalleryModalProps {
  visible: boolean;
  mode: CaptureMode;
  photos: GalleryPhoto[];
  highResPreviews: Record<string, string>;
  onClose: () => void;
  onRequestHighResPreview: (photo: GalleryPhoto) => void;
  onSharePhotos: (photos: readonly GalleryPhoto[]) => void;
  onDeletePhotos: (photoIds: readonly string[]) => void;
}

function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createDetailPanResponder(params: {
  activePhotoIndex: number | null;
  totalPhotos: number;
  translateX: Animated.Value;
  translateY: Animated.Value;
  zoomScale: Animated.Value;
  zoomPanX: Animated.Value;
  zoomPanY: Animated.Value;
  onDismissSwipe: () => void;
  onStepIndex: (delta: -1 | 1) => void;
}) {
  let axis: 'none' | 'horizontal' | 'vertical' | 'pan' | 'pinch' = 'none';
  let currentScale = 1;
  let panX = 0;
  let panY = 0;
  let panStartX = 0;
  let panStartY = 0;
  let pinchStartDist: number | null = null;
  let pinchStartScale = 1;
  let pinchStartMidX = 0;
  let pinchStartMidY = 0;
  let pinchStartPanX = 0;
  let pinchStartPanY = 0;
  let didMove = false;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  const clampPan = (x: number, y: number, scale: number) => {
    const safeScale = Math.max(1, scale);
    const maxX = ((safeScale - 1) * SCREEN_WIDTH) / 2;
    const maxY = ((safeScale - 1) * SCREEN_HEIGHT * 0.62) / 2;
    return {
      x: Math.min(Math.max(x, -maxX), maxX),
      y: Math.min(Math.max(y, -maxY), maxY),
    };
  };

  const animateZoomTo = (nextScale: number, nextX: number, nextY: number) => {
    currentScale = nextScale;
    panX = nextX;
    panY = nextY;
    Animated.parallel([
      Animated.spring(params.zoomScale, {
        toValue: nextScale,
        useNativeDriver: true,
        tension: 90,
        friction: 13,
      }),
      Animated.spring(params.zoomPanX, {
        toValue: nextX,
        useNativeDriver: true,
        tension: 90,
        friction: 13,
      }),
      Animated.spring(params.zoomPanY, {
        toValue: nextY,
        useNativeDriver: true,
        tension: 90,
        friction: 13,
      }),
    ]).start();
  };

  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_event, gesture) =>
      gesture.numberActiveTouches >= 2 ||
      Math.abs(gesture.dx) > 6 ||
      Math.abs(gesture.dy) > 6,
    onMoveShouldSetPanResponderCapture: (_event, gesture) =>
      gesture.numberActiveTouches >= 2 ||
      Math.abs(gesture.dx) > 6 ||
      Math.abs(gesture.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (event) => {
      axis = 'none';
      didMove = false;
      pinchStartDist = null;
      panStartX = panX;
      panStartY = panY;

      const touches = event.nativeEvent.touches;
      if (touches && touches.length >= 2) {
        const [t1, t2] = touches;
        axis = 'pinch';
        didMove = true;
        pinchStartDist = Math.max(
          10,
          Math.hypot(t1.pageX - t2.pageX, t1.pageY - t2.pageY),
        );
        pinchStartScale = currentScale;
        pinchStartMidX = (t1.pageX + t2.pageX) / 2;
        pinchStartMidY = (t1.pageY + t2.pageY) / 2;
        pinchStartPanX = panX;
        pinchStartPanY = panY;
      }
    },
    onPanResponderMove: (event, gesture) => {
      const touches = event.nativeEvent.touches;

      // Two-finger pinch-to-zoom (1x..5x) with simultaneous focal panning
      if (touches && touches.length >= 2) {
        const [t1, t2] = touches;
        const dist = Math.max(
          10,
          Math.hypot(t1.pageX - t2.pageX, t1.pageY - t2.pageY),
        );
        const midX = (t1.pageX + t2.pageX) / 2;
        const midY = (t1.pageY + t2.pageY) / 2;
        didMove = true;

        if (pinchStartDist === null) {
          axis = 'pinch';
          params.translateX.setValue(0);
          params.translateY.setValue(0);
          pinchStartDist = dist;
          pinchStartScale = currentScale;
          pinchStartMidX = midX;
          pinchStartMidY = midY;
          pinchStartPanX = panX;
          pinchStartPanY = panY;
          return;
        }

        axis = 'pinch';
        const nextScale = Math.min(
          5,
          Math.max(0.85, pinchStartScale * (dist / pinchStartDist)),
        );
        currentScale = nextScale;
        const clamped = clampPan(
          pinchStartPanX + (midX - pinchStartMidX),
          pinchStartPanY + (midY - pinchStartMidY),
          nextScale,
        );
        panX = clamped.x;
        panY = clamped.y;
        params.zoomScale.setValue(nextScale);
        params.zoomPanX.setValue(panX);
        params.zoomPanY.setValue(panY);
        return;
      }

      // If transitioning from 2 fingers to 1 finger mid-pinch, smoothly continue panning
      if (axis === 'pinch') {
        pinchStartDist = null;
        if (currentScale > 1.05) {
          axis = 'pan';
          panStartX = panX - gesture.dx;
          panStartY = panY - gesture.dy;
        }
        return;
      }

      if (Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5) {
        didMove = true;
      }

      // Single-finger pan when zoomed in
      if (currentScale > 1.05) {
        axis = 'pan';
        const clamped = clampPan(
          panStartX + gesture.dx,
          panStartY + gesture.dy,
          currentScale,
        );
        panX = clamped.x;
        panY = clamped.y;
        params.zoomPanX.setValue(panX);
        params.zoomPanY.setValue(panY);
        return;
      }

      // Standard 1x photo pager (horizontal) or swipe-down dismiss (vertical)
      if (axis === 'none') {
        if (Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.15) {
          axis = 'horizontal';
        } else if (gesture.dy > 6) {
          axis = 'vertical';
        }
      }

      if (axis === 'vertical') {
        params.translateY.setValue(Math.max(0, gesture.dy));
      } else if (axis === 'horizontal') {
        const hasPrev =
          params.activePhotoIndex !== null && params.activePhotoIndex > 0;
        const hasNext =
          params.activePhotoIndex !== null &&
          params.activePhotoIndex < params.totalPhotos - 1;
        let dx = gesture.dx;
        if ((dx > 0 && !hasPrev) || (dx < 0 && !hasNext)) {
          dx *= 0.28;
        }
        params.translateX.setValue(dx);
      }
    },
    onPanResponderRelease: (event, gesture) => {
      const currentAxis = axis;
      axis = 'none';
      pinchStartDist = null;

      // Double-tap toggles between 1x and 2.5x zoom centered near the tap
      if (!didMove && currentAxis === 'none') {
        const now = Date.now();
        const tapX = event.nativeEvent.pageX;
        const tapY = event.nativeEvent.pageY;
        if (
          now - lastTapTime < 280 &&
          Math.hypot(tapX - lastTapX, tapY - lastTapY) < 40
        ) {
          lastTapTime = 0;
          if (currentScale > 1.05) {
            animateZoomTo(1, 0, 0);
          } else {
            const targetScale = 2.5;
            const rawX = (SCREEN_WIDTH / 2 - tapX) * (targetScale - 1) * 0.55;
            const rawY = (SCREEN_HEIGHT / 2 - tapY) * (targetScale - 1) * 0.55;
            const clamped = clampPan(rawX, rawY, targetScale);
            animateZoomTo(targetScale, clamped.x, clamped.y);
          }
        } else {
          lastTapTime = now;
          lastTapX = tapX;
          lastTapY = tapY;
        }
        return;
      }

      if (currentAxis === 'pinch' || currentAxis === 'pan') {
        if (currentScale < 1.05) {
          animateZoomTo(1, 0, 0);
        } else {
          const finalScale = Math.min(5, Math.max(1, currentScale));
          const clamped = clampPan(panX, panY, finalScale);
          animateZoomTo(finalScale, clamped.x, clamped.y);
        }
        return;
      }

      if (currentAxis === 'vertical') {
        if (gesture.dy > 85 || gesture.vy > 0.45) {
          params.onDismissSwipe();
        } else {
          Animated.spring(params.translateY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 90,
            friction: 12,
          }).start();
        }
        return;
      }

      if (currentAxis === 'horizontal' && params.activePhotoIndex !== null) {
        const canGoPrev = params.activePhotoIndex > 0;
        const canGoNext = params.activePhotoIndex < params.totalPhotos - 1;
        const threshold = SCREEN_WIDTH * 0.22;

        if (canGoNext && (gesture.dx < -threshold || gesture.vx < -0.45)) {
          Animated.timing(params.translateX, {
            toValue: -SCREEN_WIDTH,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            params.onStepIndex(1);
            params.translateX.setValue(0);
          });
          return;
        }

        if (canGoPrev && (gesture.dx > threshold || gesture.vx > 0.45)) {
          Animated.timing(params.translateX, {
            toValue: SCREEN_WIDTH,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            params.onStepIndex(-1);
            params.translateX.setValue(0);
          });
          return;
        }

        Animated.spring(params.translateX, {
          toValue: 0,
          useNativeDriver: true,
          tension: 90,
          friction: 13,
        }).start();
      }
    },
    onPanResponderTerminate: () => {
      axis = 'none';
      pinchStartDist = null;
      if (currentScale < 1.05) {
        animateZoomTo(1, 0, 0);
      }
      Animated.parallel([
        Animated.spring(params.translateX, {
          toValue: 0,
          useNativeDriver: true,
        }),
        Animated.spring(params.translateY, {
          toValue: 0,
          useNativeDriver: true,
        }),
      ]).start();
    },
  });
}

/**
 * Fullscreen animated in-app gallery showing ONLY photos captured inside Obtura.
 * - Strictly isolated by mode (RAW vs FILM, with explicit film-stock grouping & filter).
 * - Long-press and drag across tiles to multi-select ranges (Apple/Google Photos style).
 * - Fullscreen photo viewer with BACK button, interactive swipe-down dismissal,
 *   horizontal swipe between next/previous photos, and bottom Share & Delete bar.
 */
export function ObturaGalleryModal({
  visible,
  mode,
  photos,
  highResPreviews,
  onClose,
  onRequestHighResPreview,
  onSharePhotos,
  onDeletePhotos,
}: ObturaGalleryModalProps) {
  const [selectedFilmKey, setSelectedFilmKey] = useState<string | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDragSelecting, setIsDragSelecting] = useState(false);

  const [animProgress] = useState(() => new Animated.Value(0));
  const [detailTranslateX] = useState(() => new Animated.Value(0));
  const [detailTranslateY] = useState(() => new Animated.Value(0));
  const [detailOpenProgress] = useState(() => new Animated.Value(0));
  const [detailZoomScale] = useState(() => new Animated.Value(1));
  const [detailZoomPanX] = useState(() => new Animated.Value(0));
  const [detailZoomPanY] = useState(() => new Animated.Value(0));

  // Layout tracking for continuous drag-to-select across grid tiles
  const scrollContainerRef = useRef<ComponentRef<typeof View>>(null);
  const scrollOriginRef = useRef({ x: 0, y: 0 });
  const scrollOffsetYRef = useRef(0);
  const sectionYMapRef = useRef<Record<string, number>>({});
  const gridYInSectionMapRef = useRef<Record<string, number>>({});
  const tileRectMapRef = useRef<Record<string, { sectionKey: string; rect: Rect }>>({});
  const dragAnchorIndexRef = useRef<number | null>(null);
  const baseSelectionRef = useRef<string[]>([]);

  const isSelecting = selectedIds.length > 0;

  const modePhotos = useMemo(
    () => filterPhotosByMode(photos, mode),
    [mode, photos],
  );
  const filmFilterOptions = useMemo(
    () => (mode === 'film' ? getFilmFilterOptions(modePhotos) : []),
    [mode, modePhotos],
  );
  const filmSections = useMemo(
    () => (mode === 'film' ? groupFilmPhotos(modePhotos, selectedFilmKey) : []),
    [mode, modePhotos, selectedFilmKey],
  );

  // Flat ordered list matching the visible grid (used for range drag-select & swipe navigation)
  const displayedPhotos: GalleryPhoto[] = useMemo(() => {
    if (mode === 'raw') return modePhotos;
    return filmSections.flatMap((section) => section.photos);
  }, [filmSections, mode, modePhotos]);

  const activePhoto =
    activePhotoIndex !== null &&
    activePhotoIndex >= 0 &&
    activePhotoIndex < displayedPhotos.length
      ? displayedPhotos[activePhotoIndex]
      : null;

  const prevPhoto =
    activePhotoIndex !== null && activePhotoIndex > 0
      ? displayedPhotos[activePhotoIndex - 1]
      : null;

  const nextPhoto =
    activePhotoIndex !== null && activePhotoIndex < displayedPhotos.length - 1
      ? displayedPhotos[activePhotoIndex + 1]
      : null;

  useEffect(() => {
    if (visible) {
      animProgress.setValue(0);
      Animated.timing(animProgress, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }).start();
    }
  }, [animProgress, visible]);

  // Preload crisp high-res previews for the active photo and its neighbors.
  useEffect(() => {
    if (!visible || !activePhoto) return;
    onRequestHighResPreview(activePhoto);
    if (prevPhoto) onRequestHighResPreview(prevPhoto);
    if (nextPhoto) onRequestHighResPreview(nextPhoto);
  }, [activePhoto, nextPhoto, onRequestHighResPreview, prevPhoto, visible]);

  const measureScrollOrigin = useCallback(() => {
    scrollContainerRef.current?.measureInWindow((x, y) => {
      scrollOriginRef.current = { x, y };
    });
  }, []);

  const findPhotoIndexAtPoint = useCallback(
    (pageX: number, pageY: number): number | null => {
      const contentX = pageX - scrollOriginRef.current.x;
      const contentY = pageY - scrollOriginRef.current.y + scrollOffsetYRef.current;

      for (let idx = 0; idx < displayedPhotos.length; idx += 1) {
        const photo = displayedPhotos[idx];
        const info = tileRectMapRef.current[photo.id];
        if (!info) continue;
        const secY = sectionYMapRef.current[info.sectionKey] ?? 0;
        const gridY = gridYInSectionMapRef.current[info.sectionKey] ?? 0;
        const absX = GRID_PADDING + info.rect.x;
        const absY = GRID_PADDING + secY + gridY + info.rect.y;
        if (
          contentX >= absX - 4 &&
          contentX <= absX + info.rect.width + 4 &&
          contentY >= absY - 4 &&
          contentY <= absY + info.rect.height + 4
        ) {
          return idx;
        }
      }
      return null;
    },
    [displayedPhotos],
  );

  const resetDetailZoom = useCallback(() => {
    detailZoomScale.setValue(1);
    detailZoomPanX.setValue(0);
    detailZoomPanY.setValue(0);
  }, [detailZoomPanX, detailZoomPanY, detailZoomScale]);

  const openPhotoDetail = useCallback(
    (photoId: string) => {
      const idx = displayedPhotos.findIndex((p) => p.id === photoId);
      if (idx < 0) return;
      setActivePhotoIndex(idx);
      detailTranslateX.setValue(0);
      detailTranslateY.setValue(0);
      resetDetailZoom();
      detailOpenProgress.setValue(0);
      Animated.spring(detailOpenProgress, {
        toValue: 1,
        useNativeDriver: true,
        tension: 85,
        friction: 12,
      }).start();
    },
    [
      detailOpenProgress,
      detailTranslateX,
      detailTranslateY,
      displayedPhotos,
      resetDetailZoom,
    ],
  );

  const dismissPhotoDetail = useCallback(
    (viaSwipe = false) => {
      if (viaSwipe) {
        Animated.parallel([
          Animated.timing(detailTranslateY, {
            toValue: SCREEN_HEIGHT * 0.48,
            duration: 190,
            useNativeDriver: true,
          }),
          Animated.timing(detailOpenProgress, {
            toValue: 0,
            duration: 190,
            useNativeDriver: true,
          }),
        ]).start(() => {
          setActivePhotoIndex(null);
          detailTranslateX.setValue(0);
          detailTranslateY.setValue(0);
          resetDetailZoom();
        });
      } else {
        Animated.timing(detailOpenProgress, {
          toValue: 0,
          duration: 170,
          useNativeDriver: true,
        }).start(() => {
          setActivePhotoIndex(null);
          detailTranslateX.setValue(0);
          detailTranslateY.setValue(0);
          resetDetailZoom();
        });
      }
    },
    [detailOpenProgress, detailTranslateX, detailTranslateY, resetDetailZoom],
  );

  // Combined pinch-to-zoom, pan, double-tap, horizontal pager & swipe-down dismiss gesture.
  const detailPanResponder = useMemo(
    () =>
      createDetailPanResponder({
        activePhotoIndex,
        totalPhotos: displayedPhotos.length,
        translateX: detailTranslateX,
        translateY: detailTranslateY,
        zoomScale: detailZoomScale,
        zoomPanX: detailZoomPanX,
        zoomPanY: detailZoomPanY,
        onDismissSwipe: () => dismissPhotoDetail(true),
        onStepIndex: (delta) => {
          resetDetailZoom();
          setActivePhotoIndex((i) => {
            if (i === null) return null;
            return Math.max(0, Math.min(displayedPhotos.length - 1, i + delta));
          });
        },
      }),
    [
      activePhotoIndex,
      detailTranslateX,
      detailTranslateY,
      detailZoomPanX,
      detailZoomPanY,
      detailZoomScale,
      dismissPhotoDetail,
      displayedPhotos.length,
      resetDetailZoom,
    ],
  );

  const handleAnimatedClose = useCallback(() => {
    Animated.timing(animProgress, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setActivePhotoIndex(null);
      setSelectedFilmKey(null);
      setSelectedIds([]);
      setIsDragSelecting(false);
      onClose();
    });
  }, [animProgress, onClose]);

  const toggleSelectPhoto = useCallback((photoId: string) => {
    setSelectedIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId],
    );
  }, []);

  const handleTilePress = useCallback(
    (photo: GalleryPhoto) => {
      if (isSelecting) {
        toggleSelectPhoto(photo.id);
      } else {
        openPhotoDetail(photo.id);
      }
    },
    [isSelecting, openPhotoDetail, toggleSelectPhoto],
  );

  const handleTileLongPress = useCallback(
    (photo: GalleryPhoto) => {
      measureScrollOrigin();
      const anchorIdx = displayedPhotos.findIndex((p) => p.id === photo.id);
      dragAnchorIndexRef.current = anchorIdx >= 0 ? anchorIdx : null;
      baseSelectionRef.current = selectedIds.includes(photo.id)
        ? selectedIds
        : [...selectedIds, photo.id];
      setSelectedIds(baseSelectionRef.current);
      setIsDragSelecting(true);
    },
    [displayedPhotos, measureScrollOrigin, selectedIds],
  );

  const handleGridTouchMove = useCallback(
    (event: GestureResponderEvent) => {
      if (!isDragSelecting || dragAnchorIndexRef.current === null) return;
      const { pageX, pageY } = event.nativeEvent;
      const hoveredIdx = findPhotoIndexAtPoint(pageX, pageY);
      if (hoveredIdx === null) return;

      const start = Math.min(dragAnchorIndexRef.current, hoveredIdx);
      const end = Math.max(dragAnchorIndexRef.current, hoveredIdx);
      const rangeIds = displayedPhotos.slice(start, end + 1).map((p) => p.id);
      const merged = Array.from(new Set([...baseSelectionRef.current, ...rangeIds]));
      setSelectedIds(merged);
    },
    [displayedPhotos, findPhotoIndexAtPoint, isDragSelecting],
  );

  const handleGridTouchEnd = useCallback(() => {
    if (isDragSelecting) {
      setIsDragSelecting(false);
      dragAnchorIndexRef.current = null;
    }
  }, [isDragSelecting]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffsetYRef.current = event.nativeEvent.contentOffset.y;
    },
    [],
  );

  const confirmDelete = useCallback(
    (ids: readonly string[], fromDetail: boolean) => {
      if (ids.length === 0) return;
      const count = ids.length;
      Alert.alert(
        count === 1 ? 'Delete photo?' : `Delete ${count} photos?`,
        'This removes the photo from Obtura’s gallery.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              onDeletePhotos(ids);
              setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
              if (fromDetail) {
                const remainingCount = displayedPhotos.length - ids.length;
                if (remainingCount <= 0) {
                  setActivePhotoIndex(null);
                } else {
                  setActivePhotoIndex((prev) =>
                    prev !== null ? Math.min(prev, remainingCount - 1) : null,
                  );
                }
                detailTranslateX.setValue(0);
                detailTranslateY.setValue(0);
              }
            },
          },
        ],
      );
    },
    [detailTranslateX, detailTranslateY, displayedPhotos.length, onDeletePhotos],
  );

  const selectedPhotos = useMemo(() => {
    if (!isSelecting) return [];
    const idSet = new Set(selectedIds);
    return displayedPhotos.filter((p) => idSet.has(p.id));
  }, [displayedPhotos, isSelecting, selectedIds]);

  const containerStyle = {
    opacity: animProgress,
    transform: [
      {
        translateY: animProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [28, 0],
        }),
      },
      {
        scale: animProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.97, 1],
        }),
      },
    ],
  };

  const detailBackdropOpacity = Animated.multiply(
    detailOpenProgress,
    detailTranslateY.interpolate({
      inputRange: [0, 260],
      outputRange: [1, 0.2],
      extrapolate: 'clamp',
    }),
  );

  const detailCardScale = detailTranslateY.interpolate({
    inputRange: [0, 260],
    outputRange: [1, 0.86],
    extrapolate: 'clamp',
  });

  const renderTile = (
    photo: GalleryPhoto,
    sectionKey: string,
    showRawBadge: boolean,
  ) => {
    const isSelected = selectedIds.includes(photo.id);
    return (
      <Pressable
        key={photo.id}
        onPress={() => handleTilePress(photo)}
        onLongPress={() => handleTileLongPress(photo)}
        delayLongPress={240}
        onLayout={(e) => {
          tileRectMapRef.current[photo.id] = {
            sectionKey,
            rect: e.nativeEvent.layout,
          };
        }}
        style={[styles.tile, isSelected ? styles.tileSelected : undefined]}
      >
        <Image
          source={{ uri: photo.localUri }}
          style={[styles.tileImage, isSelected ? styles.tileImageSelected : undefined]}
          resizeMode="cover"
        />
        {showRawBadge ? (
          <View style={styles.tileBadge}>
            <Text style={styles.tileBadgeOrange}>
              {photo.isProRaw ? 'ProRAW' : 'DNG'}
            </Text>
          </View>
        ) : null}
        {isSelecting ? (
          <View
            style={[
              styles.selectCircle,
              isSelected ? styles.selectCircleActive : undefined,
            ]}
          >
            {isSelected ? <Text style={styles.selectCheck}>✓</Text> : null}
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleAnimatedClose}
    >
      <Animated.View style={[styles.fullscreen, containerStyle]}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          {/* Top header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.headerTitle}>
                {isSelecting
                  ? `${selectedIds.length} SELECTED`
                  : mode === 'raw'
                    ? 'RAW GALLERY'
                    : 'FILM GALLERY'}
              </Text>
              {!isSelecting ? (
                <View style={styles.countBadge}>
                  <Text
                    style={[
                      styles.countBadgeText,
                      mode === 'raw' ? styles.orangeText : styles.greenText,
                    ]}
                  >
                    {modePhotos.length} {modePhotos.length === 1 ? 'SHOT' : 'SHOTS'}
                  </Text>
                </View>
              ) : null}
            </View>

            {isSelecting ? (
              <Pressable
                onPress={() => {
                  setSelectedIds([]);
                  setIsDragSelecting(false);
                }}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>CANCEL</Text>
              </Pressable>
            ) : (
              <Pressable onPress={handleAnimatedClose} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>CLOSE</Text>
              </Pressable>
            )}
          </View>

          {/* Film stock filter pills (FILM mode only) */}
          {mode === 'film' && filmFilterOptions.length > 0 ? (
            <View style={styles.filterBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                <Pressable
                  onPress={() => setSelectedFilmKey(null)}
                  style={[
                    styles.filterPill,
                    selectedFilmKey === null ? styles.filterPillActive : undefined,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      selectedFilmKey === null
                        ? styles.filterPillTextActive
                        : undefined,
                    ]}
                  >
                    All ({modePhotos.length})
                  </Text>
                </Pressable>

                {filmFilterOptions.map((opt) => {
                  const selected = selectedFilmKey === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setSelectedFilmKey(opt.key)}
                      style={[
                        styles.filterPill,
                        selected ? styles.filterPillActive : undefined,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          selected ? styles.filterPillTextActive : undefined,
                        ]}
                      >
                        {opt.name} ({opt.count})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Gallery content with drag-to-multi-select support */}
          {modePhotos.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {mode === 'raw' ? 'NO RAW SHOTS YET' : 'NO FILM SHOTS YET'}
              </Text>
              <Text style={styles.emptySub}>
                {mode === 'raw'
                  ? 'Photos captured in RAW MANUAL mode appear here as DNG files.'
                  : 'Photos captured in FILM mode appear here grouped by film stock.'}
              </Text>
            </View>
          ) : (
            <View
              ref={scrollContainerRef}
              style={styles.gridWrapper}
              onLayout={measureScrollOrigin}
              onTouchMove={handleGridTouchMove}
              onTouchEnd={handleGridTouchEnd}
              onTouchCancel={handleGridTouchEnd}
            >
              <ScrollView
                scrollEnabled={!isDragSelecting}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                contentContainerStyle={styles.scrollContent}
              >
                {mode === 'raw' ? (
                  <View
                    style={styles.filmSection}
                    onLayout={(e) => {
                      sectionYMapRef.current.raw = e.nativeEvent.layout.y;
                    }}
                  >
                    <View style={styles.sectionHeader}>
                      <Text style={styles.sectionTitle}>RAW · DNG CAPTURES</Text>
                      <Text style={styles.sectionCount}>{modePhotos.length}</Text>
                    </View>
                    <View
                      style={styles.grid}
                      onLayout={(e) => {
                        gridYInSectionMapRef.current.raw = e.nativeEvent.layout.y;
                      }}
                    >
                      {modePhotos.map((photo) => renderTile(photo, 'raw', true))}
                    </View>
                  </View>
                ) : (
                  filmSections.map((section) => (
                    <View
                      key={section.filmKey}
                      style={styles.filmSection}
                      onLayout={(e) => {
                        sectionYMapRef.current[section.filmKey] =
                          e.nativeEvent.layout.y;
                      }}
                    >
                      <View style={styles.sectionHeader}>
                        <View style={styles.filmHeaderLeft}>
                          <View style={styles.filmDot} />
                          <Text style={styles.sectionTitle}>
                            {section.filmName.toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.sectionCount}>
                          {section.photos.length}{' '}
                          {section.photos.length === 1 ? 'PHOTO' : 'PHOTOS'}
                        </Text>
                      </View>

                      <View
                        style={styles.grid}
                        onLayout={(e) => {
                          gridYInSectionMapRef.current[section.filmKey] =
                            e.nativeEvent.layout.y;
                        }}
                      >
                        {section.photos.map((photo) =>
                          renderTile(photo, section.filmKey, false),
                        )}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          )}

          {/* Bottom selection action bar (appears only after long-pressing a photo) */}
          {isSelecting ? (
            <View style={styles.bottomActionBar}>
              <Pressable
                onPress={() => {
                  if (selectedPhotos.length > 0) {
                    onSharePhotos(selectedPhotos);
                  }
                }}
                disabled={selectedPhotos.length === 0}
                style={({ pressed }) => [
                  styles.actionBtn,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <Text style={styles.actionBtnText}>SHARE</Text>
              </Pressable>

              <Text style={styles.selectionHint}>
                {selectedIds.length}{' '}
                {selectedIds.length === 1 ? 'photo' : 'photos'}
              </Text>

              <Pressable
                onPress={() => confirmDelete(selectedIds, false)}
                style={({ pressed }) => [
                  styles.deleteBtn,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <Text style={styles.deleteBtnText}>DELETE</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Fullscreen detail viewer: BACK button + swipe-down dismiss + horizontal photo pager */}
          {activePhoto && activePhotoIndex !== null ? (
            <Animated.View
              style={[
                styles.detailOverlay,
                { opacity: detailBackdropOpacity },
              ]}
            >
              <SafeAreaView style={styles.detailSafe} edges={['top', 'bottom']}>
                <View style={styles.detailHeader}>
                  <Pressable
                    onPress={() => dismissPhotoDetail(false)}
                    style={styles.closeBtn}
                  >
                    <Text style={styles.closeBtnText}>BACK</Text>
                  </Pressable>

                  <View style={styles.detailTitleWrap}>
                    <Text style={styles.detailFilmTag} numberOfLines={1}>
                      {activePhoto.mode === 'raw'
                        ? activePhoto.isProRaw
                          ? 'RAW · ProRAW DNG'
                          : 'RAW · Bayer DNG'
                        : `FILM · ${activePhoto.filmProfileName}`}
                    </Text>
                    <Text style={styles.detailDate}>
                      {formatDate(activePhoto.createdAt)} · {activePhotoIndex + 1}/
                      {displayedPhotos.length}
                    </Text>
                  </View>

                  <View style={styles.headerSpacer} />
                </View>

                <View
                  style={styles.detailStage}
                  {...detailPanResponder.panHandlers}
                >
                  <Animated.View
                    style={[
                      styles.carouselTrack,
                      {
                        transform: [
                          { translateX: detailTranslateX },
                          { translateY: detailTranslateY },
                          { scale: detailCardScale },
                        ],
                      },
                    ]}
                  >
                    {/* Previous photo (off-screen left) */}
                    {prevPhoto ? (
                      <View style={[styles.carouselSlide, styles.prevSlide]}>
                        <Image
                          source={{
                            uri: highResPreviews[prevPhoto.id] ?? prevPhoto.localUri,
                          }}
                          style={styles.detailImage}
                          resizeMode="contain"
                        />
                      </View>
                    ) : null}

                    {/* Current photo (supports pinch-to-zoom, pan & double-tap zoom) */}
                    <View style={styles.carouselSlide}>
                      <Animated.View
                        style={[
                          styles.zoomFrame,
                          {
                            transform: [
                              { translateX: detailZoomPanX },
                              { translateY: detailZoomPanY },
                              { scale: detailZoomScale },
                            ],
                          },
                        ]}
                      >
                        <Image
                          source={{
                            uri:
                              highResPreviews[activePhoto.id] ?? activePhoto.localUri,
                          }}
                          style={styles.detailImage}
                          resizeMode="contain"
                        />
                      </Animated.View>
                    </View>

                    {/* Next photo (off-screen right) */}
                    {nextPhoto ? (
                      <View style={[styles.carouselSlide, styles.nextSlide]}>
                        <Image
                          source={{
                            uri: highResPreviews[nextPhoto.id] ?? nextPhoto.localUri,
                          }}
                          style={styles.detailImage}
                          resizeMode="contain"
                        />
                      </View>
                    ) : null}
                  </Animated.View>
                </View>

                <View style={styles.metaBar}>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>ISO</Text>
                    <Text style={styles.greenText}>
                      {activePhoto.iso > 0 ? Math.round(activePhoto.iso) : '--'}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>SHUTTER</Text>
                    <Text style={styles.orangeText}>
                      {formatShutterSpeed(activePhoto.exposureDurationSeconds)}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>FORMAT</Text>
                    <Text style={styles.chromeText}>
                      {activePhoto.format.toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>SIZE</Text>
                    <Text style={styles.chromeText}>
                      {activePhoto.width > 0
                        ? `${activePhoto.width}×${activePhoto.height}`
                        : '--'}
                    </Text>
                  </View>
                </View>

                <View style={styles.bottomActionBar}>
                  <Pressable
                    onPress={() => onSharePhotos([activePhoto])}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      pressed ? styles.pressed : undefined,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Share photo"
                  >
                    <Text style={styles.actionBtnText}>SHARE</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => confirmDelete([activePhoto.id], true)}
                    style={({ pressed }) => [
                      styles.deleteBtn,
                      pressed ? styles.pressed : undefined,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Delete photo"
                  >
                    <Text style={styles.deleteBtnText}>DELETE</Text>
                  </Pressable>
                </View>
              </SafeAreaView>
            </Animated.View>
          ) : null}
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullscreen: {
    flex: 1,
    backgroundColor: colors.body,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    color: colors.chromeLight,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  countBadge: {
    backgroundColor: colors.lcdBackground,
    borderWidth: 1,
    borderColor: colors.lcdBorder,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  closeBtn: {
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.chromeEdge,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeBtnText: {
    color: colors.chromeLight,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  headerSpacer: {
    width: 56,
  },
  filterBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    paddingVertical: 10,
  },
  filterRow: {
    paddingHorizontal: 14,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.bodyRaised,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  filterPillActive: {
    backgroundColor: colors.leatherette,
    borderColor: colors.chromeLight,
  },
  filterPillText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: colors.chromeLight,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyTitle: {
    color: colors.chromeLight,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  gridWrapper: {
    flex: 1,
  },
  scrollContent: {
    padding: GRID_PADDING,
    gap: 20,
    paddingBottom: 24,
  },
  filmSection: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  filmHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  filmDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.lcdGreen,
  },
  sectionTitle: {
    color: colors.chromeLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  sectionCount: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.bodyRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
  },
  tileSelected: {
    borderWidth: 2,
    borderColor: colors.chromeLight,
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  tileImageSelected: {
    opacity: 0.72,
  },
  tileBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  tileBadgeOrange: {
    color: colors.lcdOrange,
    fontFamily: MONO_FONT,
    fontSize: 8,
    fontWeight: '800',
  },
  selectCircle: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.chromeLight,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectCircleActive: {
    backgroundColor: colors.chromeLight,
  },
  selectCheck: {
    color: colors.textOnChrome,
    fontSize: 12,
    fontWeight: '900',
  },
  bottomActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: colors.bodyRaised,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  selectionHint: {
    color: colors.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  actionBtn: {
    backgroundColor: colors.chrome,
    borderWidth: 1,
    borderColor: colors.chromeLight,
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  actionBtnText: {
    color: colors.textOnChrome,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  deleteBtn: {
    backgroundColor: 'rgba(211, 36, 47, 0.16)',
    borderWidth: 1,
    borderColor: colors.shutterRed,
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  deleteBtnText: {
    color: '#FF453A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  pressed: {
    opacity: 0.72,
  },
  detailOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.black,
  },
  detailSafe: {
    flex: 1,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
    gap: 10,
  },
  detailTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  detailFilmTag: {
    color: colors.chromeLight,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  detailDate: {
    color: colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  detailStage: {
    flex: 1,
    overflow: 'hidden',
  },
  carouselTrack: {
    flex: 1,
    position: 'relative',
  },
  carouselSlide: {
    ...StyleSheet.absoluteFill,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomFrame: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  prevSlide: {
    transform: [{ translateX: -SCREEN_WIDTH }],
  },
  nextSlide: {
    transform: [{ translateX: SCREEN_WIDTH }],
  },
  detailImage: {
    width: '100%',
    height: '100%',
  },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.lcdBackground,
  },
  metaItem: {
    alignItems: 'center',
    gap: 2,
  },
  metaLabel: {
    color: colors.lcdDim,
    fontFamily: MONO_FONT,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
  },
  greenText: {
    color: colors.lcdGreen,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  orangeText: {
    color: colors.lcdOrange,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  chromeText: {
    color: colors.chromeLight,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
});
